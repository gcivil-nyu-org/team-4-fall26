"""Private conversations are visible only to their two participants."""

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

pytestmark = pytest.mark.django_db


def test_two_guests_can_start_and_exchange_private_messages(existing_guest_community):
    first, community_id = existing_guest_community
    channel_id = first.get(f"/communities/{community_id}").data["channels"][0]["id"]
    second = APIClient()
    assert second.post(f"/communities/{community_id}/join").status_code == 200
    channel_path = f"/communities/{community_id}/channels/{channel_id}/messages"
    public_message_id = second.post(channel_path, {"content": "Can we study?"}).data["id"]
    started = first.post(f"{channel_path}/{public_message_id}/dm")
    assert started.status_code == 201
    dm_id = started.data["id"]
    assert second.get("/dms").data["items"][0]["id"] == dm_id
    assert first.post(f"{channel_path}/{public_message_id}/dm").data["id"] == dm_id
    third = APIClient()
    assert third.get(f"/dms/{dm_id}/messages").status_code == 403
    assert third.post(f"/communities/{community_id}/join").status_code == 200
    assert third.get(f"/dms/{dm_id}/messages").status_code == 404

    messages = f"/dms/{dm_id}/messages"
    sent = first.post(messages, {"content": "Sure, Friday at 2."})
    assert sent.status_code == 201
    message_id = sent.data["id"]
    assert second.get(messages).data["items"][0]["content"] == "Sure, Friday at 2."
    assert second.patch(f"{messages}/{message_id}", {"content": "No"}).status_code == 403
    assert first.patch(f"{messages}/{message_id}", {"content": "Friday at 3."}).status_code == 200
    assert second.post(messages, {"content": "Works!", "reply_to": message_id}).status_code == 201
    assert first.delete(f"{messages}/{message_id}").status_code == 204
    assert second.get(messages).data["items"][0]["deleted_at"] is not None


def test_guest_can_start_dm_with_account_member(existing_guest_community):
    owner, community_id = existing_guest_community
    user = get_user_model().objects.create_user(username="student", password="test-password")
    account = APIClient()
    account.force_authenticate(user=user)
    assert account.post(f"/communities/{community_id}/join").status_code == 200
    started = owner.post(f"/communities/{community_id}/dms", {"user_id": str(user.pk)})
    assert started.status_code == 201
    assert account.get("/dms").data["items"][0]["id"] == started.data["id"]
    assert account.post(f"/dms/{started.data['id']}/messages", {"content": "Hi"}).status_code == 201


def test_member_list_includes_guests_and_can_start_private_conversation(existing_guest_community):
    owner, community_id = existing_guest_community
    second = APIClient()
    assert second.post(f"/communities/{community_id}/join").status_code == 200

    listed = owner.get(f"/communities/{community_id}/members").data
    assert listed["guest_count"] == 2
    assert len(listed["guest_items"]) == 2
    first_page = owner.get(f"/communities/{community_id}/members?limit=1").data
    second_page = owner.get(f"/communities/{community_id}/members?limit=1&offset=1").data
    assert first_page["guest_has_more"]
    assert first_page["guest_items"][0]["id"] != second_page["guest_items"][0]["id"]
    other = next(item for item in listed["guest_items"] if not item["is_me"])
    assert other["display_name"].startswith("Guest ")
    started = owner.post(f"/communities/{community_id}/dms", {"guest_member_id": other["id"]})
    assert started.status_code == 201
    assert second.get("/dms").data["items"][0]["id"] == started.data["id"]


def test_people_search_returns_only_other_shared_members(existing_guest_community):
    owner, community_id = existing_guest_community
    user = get_user_model().objects.create_user(username="MayaChen")
    member = APIClient()
    member.force_authenticate(user=user)
    path = "/chat/people?q=AYA"
    assert owner.get(path).data["items"] == []
    member.post(f"/communities/{community_id}/join")
    [person] = owner.get(path).data["items"]
    assert person["name"] == "MayaChen"
    assert owner.post(f"/communities/{community_id}/dms", person["target"]).status_code == 201
    assert member.get(path).data["items"] == []
    assert APIClient().get(path).data["items"] == []


def test_starting_a_deleted_conversation_restores_it_for_the_caller(existing_guest_community):
    owner, community_id = existing_guest_community
    other = APIClient()
    assert other.post(f"/communities/{community_id}/join").status_code == 200
    [guest] = [
        m
        for m in owner.get(f"/communities/{community_id}/members").data["guest_items"]
        if not m["is_me"]
    ]
    start = f"/communities/{community_id}/dms"
    target = {"guest_member_id": guest["id"]}
    original = owner.post(start, target)
    assert original.status_code == 201
    conversation_id = original.data["id"]
    url = f"/dms/{conversation_id}"
    assert owner.post(f"{url}/messages", {"content": "Original history"}).status_code == 201
    assert owner.delete(f"{url}/preferences").status_code == 204
    assert other.delete(f"{url}/preferences").status_code == 204

    assert owner.post(start, target).data["id"] == conversation_id
    assert owner.get(url).status_code == 200
    assert owner.get(f"{url}/messages").data["items"][0]["content"] == "Original history"
    assert owner.get("/dms").data["items"][0]["id"] == conversation_id
    assert other.get(url).status_code == 404
