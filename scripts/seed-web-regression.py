"""Run through Django's shell on the QueueUp development backend."""

from datetime import timedelta
from urllib.parse import urlsplit

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from league.models import AnonymousParticipant, Round, Season, Submission


dev_host = "queueup-dev.kingdmvr.com"
if dev_host not in settings.ALLOWED_HOSTS and urlsplit(settings.PUBLIC_URL).hostname != dev_host:
    raise SystemExit(f"Run only on the development backend at {dev_host}.")

now = timezone.now()
day = timedelta(days=1)
web_origin = "http://localhost:8082"
round_windows = {
    "Upcoming": (now + day, now + 2 * day, now + 3 * day, now + 4 * day),
    "Submissions": (now - day, now + day, now + 2 * day, now + 3 * day),
    "Voting": (now - 2 * day, now - day, now + day, now + 2 * day),
    "Locked": (now - 3 * day, now - 2 * day, now - day, now + day),
}

with transaction.atomic():
    season = Season.objects.create(
        name=f"Web regression {now:%Y-%m-%d %H:%M:%S %Z}",
        starts_at=now - 4 * day,
        ends_at=now + 5 * day,
        active=False,
    )
    rounds = {}
    for phase, (opens, closes, voting_ends, reveal) in round_windows.items():
        rounds[phase] = Round.objects.create(
            season=season,
            prompt=f"Web regression — {phase}",
            goes_live_at=now - 4 * day,
            submission_opens=opens,
            submission_deadline=closes,
            voting_deadline=voting_ends,
            reveal_at=reveal,
            archived=True,
            announcement_notification_sent=True,
            submission_notification_sent=True,
            submission_reminder_notification_sent=True,
            voting_notification_sent=True,
            voting_reminder_notification_sent=True,
            reveal_notification_sent=True,
        )
    for track_id, title, artist in (
        ("4cOdK2wGLETKBW3PvgPWqT", "Never Gonna Give You Up", "Rick Astley"),
        ("7qiZfU4dY1lWllzX7mPBI3", "Shape of You", "Ed Sheeran"),
    ):
        Submission.objects.create(
            round=rounds["Voting"],
            anonymous_participant=AnonymousParticipant.objects.create(),
            spotify_track_id=track_id,
            spotify_uri=f"spotify:track:{track_id}",
            spotify_url=f"https://open.spotify.com/track/{track_id}",
            title=title,
            artist=artist,
        )

print(f"Test season ID: {season.pk}")
for phase, round_obj in rounds.items():
    print(f"{phase}: {web_origin}/round/{round_obj.pk}")
