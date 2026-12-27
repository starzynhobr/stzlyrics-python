import json

import pytest

from stzlyrics import settings


@pytest.mark.parametrize("tag, expected", [
    ("pt-PT", "pt-BR"), ("pt_BR", "pt-BR"), ("pt-AO", "pt-BR"), ("en-GB", "en"),
    ("es-MX", "es"), ("it_IT", "it"), ("DE-at", "de"), ("fr-CA", "fr"), ("ja", "ja"),
    ("ko-KR", "en"), ("", "en"),
])
def test_default_language(tag, expected):
    assert settings.default_language(tag) == expected


@pytest.mark.parametrize("language", settings.LANGUAGES)
def test_saved_language_wins(tmp_path, monkeypatch, language):
    path = tmp_path / "settings.json"
    path.write_text(json.dumps({"language": language}), encoding="utf-8")
    monkeypatch.setattr(settings, "display_language", lambda: pytest.fail("unexpected display language lookup"))
    assert settings.Settings(path).values["language"] == language


def test_missing_language_is_saved_with_first_change(tmp_path, monkeypatch):
    path = tmp_path / "settings.json"
    path.write_text('{"size": 125}', encoding="utf-8")
    monkeypatch.setattr(settings, "display_language", lambda: "es_MX")
    first = settings.Settings(path)
    assert first.values["language"] == "es"
    assert first.update({"onboarded": True})
    monkeypatch.setattr(settings, "display_language", lambda: "de_DE")
    assert settings.Settings(path).values["language"] == "es"
