import numpy as np

from stzlyrics.pulse import Pulse

RATE = 48_000
FRAME = RATE // 60


def run(wave):
    pulse = Pulse(RATE)
    out = []
    for start in range(0, len(wave) - FRAME, FRAME):
        pulse.feed(np.column_stack([wave[start : start + FRAME]] * 2))
        out.append(pulse.advance(1 / 60))
    return np.array(out)


def kicks(seconds, bpm=120, level=0.4):
    time = np.arange(int(seconds * RATE)) / RATE
    since = time % (60 / bpm)
    noise = np.random.default_rng(1).normal(0, 0.02, len(time))
    return level * np.sin(2 * np.pi * 60 * since) * np.exp(-since * 14) + noise


def test_every_kick_is_a_beat_and_fades_before_the_next():
    beats = run(kicks(8))[:, 0]
    for kick in range(6, 15):
        frame = int(kick * 0.5 * 60)
        assert beats[frame : frame + 5].max() > 0.7  # within 80 ms
        assert beats[frame + 24] < 0.35


def test_a_steady_sound_has_no_beat():
    time = np.arange(RATE * 6) / RATE
    assert run(0.3 * np.sin(2 * np.pi * 80 * time))[120:, 0].max() < 0.1


def test_a_louder_part_lifts_and_silence_rests():
    verse, chorus = kicks(12, level=0.12), kicks(6, level=0.12) * 2.2
    lifts = run(np.concatenate([verse, chorus, np.zeros(RATE * 4)]))[:, 1]
    assert lifts[600:700].max() < 0.2
    assert lifts[960:1060].max() > 0.6
    assert lifts[-1] < 0.05
