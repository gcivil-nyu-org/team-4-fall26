"""Tests for a business owner managing their own listings.

Authentication is forced rather than signed: the Auth0 token check has its own
tests in ``accounts/tests``, and what matters here is who may change which spot.
"""

from __future__ import annotations

from typing import Any

import pytest
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from rest_framework.test import APIClient

from accounts.models import Account, AccountType
from spots.models import StudySpot

pytestmark = pytest.mark.django_db

LISTING: dict[str, Any] = {
    "name": "Quiet Corner Cafe",
    "category": "cafe",
    "address": "12 Bleecker Street, New York, NY 10012",
    "borough": "manhattan",
    "latitude": 40.7259,
    "longitude": -73.9946,
    "opening_hours": "Mo-Fr 08:00-18:00",
}


def account(subject: str, account_type: str = AccountType.BUSINESS) -> Account:
    user = get_user_model().objects.create(username=subject)
    return Account.objects.create(
        user=user,
        account_type=account_type,
        business_name=subject if account_type == AccountType.BUSINESS else "",
    )


def client_for(owner: Account | None) -> APIClient:
    client = APIClient()
    if owner is not None:
        client.force_authenticate(user=owner.user)
    return client


@pytest.fixture
def owner() -> Account:
    return account("auth0|owner")


@pytest.fixture
def listing(owner: Account) -> StudySpot:
    response = client_for(owner).post("/listings", LISTING, format="json")
    assert response.status_code == 201
    return StudySpot.objects.get(pk=response.json()["id"])


class TestCreating:
    def test_a_business_creates_a_pending_listing(self, owner: Account) -> None:
        response = client_for(owner).post("/listings", LISTING, format="json")

        assert response.status_code == 201
        body = response.json()
        assert body["id"].startswith("listing:")
        assert body["borough"] == "Manhattan"
        assert StudySpot.objects.get(pk=body["id"]).owner == owner
        assert body["listing_status"] == "pending"
        assert APIClient().get(f"/spots/{body['id']}").status_code == 404

    def test_a_student_cannot(self) -> None:
        student = account("auth0|student", AccountType.STUDENT)

        response = client_for(student).post("/listings", LISTING, format="json")

        assert response.status_code == 403
        assert not StudySpot.objects.exists()

    def test_an_anonymous_caller_cannot(self) -> None:
        assert client_for(None).post("/listings", LISTING, format="json").status_code == 401

    @pytest.mark.parametrize(
        "change",
        [
            {"id": "facdb:bobst"},
            {"listing_status": "approved"},
            {"subway_station": "Bleecker St"},
            {"latitude": 91},
            {"latitude": 51.5074, "longitude": -0.1278},
            {"name": "x" * 121},
            {"address": "x" * 201},
            {"opening_hours": "x" * 301},
            {"neighborhood": "Unknown place"},
            {"borough": "Hoboken"},
            {"category": "coffee shop"},
            {"category": "public_library"},
            {"address": ""},
        ],
    )
    def test_rejects_what_an_owner_cannot_set(self, owner: Account, change: dict) -> None:
        response = client_for(owner).post("/listings", {**LISTING, **change}, format="json")

        assert response.status_code == 422
        assert not StudySpot.objects.exists()


class TestOwnership:
    def test_lists_only_the_callers_listings(self, owner: Account, listing: StudySpot) -> None:
        other = account("auth0|other")

        assert [item["id"] for item in client_for(owner).get("/listings").json()["items"]] == [
            listing.pk
        ]
        assert client_for(other).get("/listings").json()["items"] == []

    def test_the_owner_updates_their_listing(self, owner: Account, listing: StudySpot) -> None:
        response = client_for(owner).patch(
            f"/listings/{listing.pk}", {"name": "Louder Corner Cafe"}, format="json"
        )

        assert response.status_code == 200
        assert response.json()["name"] == "Louder Corner Cafe"
        listing.refresh_from_db()
        assert listing.name == "Louder Corner Cafe"
        assert listing.address == LISTING["address"]

    def test_the_owner_deletes_their_listing(self, owner: Account, listing: StudySpot) -> None:
        response = client_for(owner).delete(f"/listings/{listing.pk}")

        assert response.status_code == 204
        assert not StudySpot.objects.filter(pk=listing.pk).exists()

    def test_another_business_cannot_touch_it(self, listing: StudySpot) -> None:
        other = client_for(account("auth0|other"))

        patched = other.patch(f"/listings/{listing.pk}", {"name": "Mine now"}, format="json")
        deleted = other.delete(f"/listings/{listing.pk}")

        assert patched.status_code == 404
        assert deleted.status_code == 404
        listing.refresh_from_db()
        assert listing.name == LISTING["name"]

    def test_an_imported_spot_is_nobodys_listing(self, owner: Account) -> None:
        imported = StudySpot.objects.create(
            id="facdb:bobst",
            name="Bobst Library",
            category="academic_library",
            borough="Manhattan",
            latitude=40.7295,
            longitude=-73.9973,
        )

        assert client_for(owner).delete(f"/listings/{imported.pk}").status_code == 404
        assert StudySpot.objects.filter(pk=imported.pk).exists()


DETAILS: dict[str, Any] = {
    "description": "Long tables by the window and a quiet back room.",
    "time_limit_minutes": 120,
    "availability": "limited",
}


def imported_spot(**fields: Any) -> StudySpot:
    return StudySpot.objects.create(
        id="facdb:bobst",
        name="Bobst Library",
        category="academic_library",
        borough="Manhattan",
        latitude=40.7295,
        longitude=-73.9973,
        **fields,
    )


class TestDescriptionTimeLimitAndAvailability:
    def test_created_with_them(self, owner: Account) -> None:
        response = client_for(owner).post("/listings", {**LISTING, **DETAILS}, format="json")

        assert response.status_code == 201
        body = response.json()
        assert {name: body[name] for name in DETAILS} == DETAILS
        spot = StudySpot.objects.get(pk=body["id"])
        assert {name: getattr(spot, name) for name in DETAILS} == DETAILS

    def test_absent_means_null(self, owner: Account, listing: StudySpot) -> None:
        item = client_for(owner).get("/listings").json()["items"][0]

        assert {name: item[name] for name in DETAILS} == dict.fromkeys(DETAILS)

    def test_a_patch_changes_only_what_it_names(self, owner: Account, listing: StudySpot) -> None:
        client = client_for(owner)
        client.patch(f"/listings/{listing.pk}", DETAILS, format="json")

        response = client.patch(f"/listings/{listing.pk}", {"availability": "full"}, format="json")

        assert response.status_code == 200
        listing.refresh_from_db()
        assert listing.availability == "full"
        assert listing.description == DETAILS["description"]
        assert listing.time_limit_minutes == DETAILS["time_limit_minutes"]

    def test_a_patch_clears_them_with_null(self, owner: Account, listing: StudySpot) -> None:
        client = client_for(owner)
        client.patch(f"/listings/{listing.pk}", DETAILS, format="json")

        response = client.patch(f"/listings/{listing.pk}", dict.fromkeys(DETAILS), format="json")

        assert response.status_code == 200
        listing.refresh_from_db()
        assert (listing.description, listing.time_limit_minutes, listing.availability) == (
            None,
            None,
            None,
        )

    @pytest.mark.parametrize("minutes", [1, 1440])
    def test_accepts_the_time_limit_bounds(self, owner: Account, minutes: int) -> None:
        response = client_for(owner).post(
            "/listings", {**LISTING, "time_limit_minutes": minutes}, format="json"
        )

        assert response.status_code == 201
        assert response.json()["time_limit_minutes"] == minutes

    def test_accepts_the_longest_description(self, owner: Account) -> None:
        response = client_for(owner).post(
            "/listings", {**LISTING, "description": "x" * 2000}, format="json"
        )

        assert response.status_code == 201

    @pytest.mark.parametrize(
        "change",
        [
            {"description": ""},
            {"description": "x" * 2001},
            {"time_limit_minutes": 0},
            {"time_limit_minutes": -30},
            {"time_limit_minutes": 1441},
            {"time_limit_minutes": "two hours"},
            {"time_limit_minutes": 90.5},
            {"availability": ""},
            {"availability": "some"},
            {"availability": "Plenty"},
        ],
    )
    def test_rejects_invalid_values(self, owner: Account, listing: StudySpot, change: dict) -> None:
        client = client_for(owner)

        created = client.post("/listings", {**LISTING, **change}, format="json")
        patched = client.patch(f"/listings/{listing.pk}", change, format="json")

        assert created.status_code == 422
        assert patched.status_code == 422
        assert StudySpot.objects.count() == 1
        listing.refresh_from_db()
        assert (listing.description, listing.time_limit_minutes, listing.availability) == (
            None,
            None,
            None,
        )

    def test_an_imported_spot_serves_them_as_null(self) -> None:
        spot = imported_spot()

        body = APIClient().get(f"/spots/{spot.pk}").json()

        assert {name: body[name] for name in DETAILS} == dict.fromkeys(DETAILS)

    @pytest.mark.parametrize(
        "fields",
        [
            {"time_limit_minutes": 0},
            {"time_limit_minutes": 1441},
            {"availability": ""},
            {"availability": "some"},
        ],
    )
    def test_the_database_refuses_invalid_values(self, fields: dict) -> None:
        with pytest.raises(IntegrityError), transaction.atomic():
            imported_spot(**fields)


def test_listing_does_not_move_neighborhood_centre(owner: Account) -> None:
    location = {**LISTING, "neighborhood": "Greenwich Village"}
    centre = imported_spot(neighborhood=location["neighborhood"])
    client = client_for(owner)
    listing = client.post("/listings", location, format="json")
    assert listing.status_code == 201
    url = f"/listings/{listing.data['id']}"
    assert client.patch(url, {"latitude": 51.5074}, format="json").status_code == 422
    # A coordinate-only change is checked against the city bounds, not the
    # declared neighborhood: there is no neighborhood geometry to check it
    # against, so a listing may move within the city while its label stays.
    assert client.patch(url, {"latitude": 40.9}, format="json").status_code == 200

    response = APIClient().get("/spots", {"near_neighborhood": "Greenwich Village"})
    assert response.status_code == 200
    assert response.data["items"][0]["id"] == centre.pk
    assert response.data["items"][0]["distance_metres"] == 0
