import numpy as np
import pytest

from stzlyrics.spectrum import DETAIL, LAYOUTS, Analyzer, band_centres

RATE = 48_000


def tone(frequency, level=0.0, seconds=1.5, rate=RATE, phase=0.7):
    wave = 10 ** (level / 20) * np.sin(2 * np.pi * frequency * np.arange(int(seconds * rate)) / rate + phase)
    return np.column_stack([wave, wave])


def analyse(samples, lines=61, detail="balanced", rate=RATE):
    analyzer = Analyzer(rate, lines, detail)
    analyzer.feed(samples)
    return analyzer, analyzer.levels()


def test_bands_cover_the_audible_range():
    assert np.round(band_centres(11)).astype(int).tolist() == [20, 39, 78, 156, 312, 625, 1250, 2500, 5000, 10000, 20000]
    for lines in LAYOUTS:
        centres = band_centres(lines)
        assert len(centres) == lines
        assert 19 < centres[0] < 20.5 and 19_500 < centres[-1] < 20_500


@pytest.mark.parametrize("lines", LAYOUTS)
@pytest.mark.parametrize("detail", DETAIL)
def test_a_tone_reads_its_true_level_in_its_own_band(lines, detail):
    centres = band_centres(lines)
    for index in range(0, lines, max(1, lines // 12)):
        if centres[index] < 60 and detail == "fast":
            continue
        _, levels = analyse(tone(centres[index], -20), lines, detail)
        assert levels[index] == pytest.approx(-20, abs=0.1), centres[index]
        assert levels.max() < -19.8


@pytest.mark.parametrize("rate", (44_100, 48_000, 96_000, 192_000))
def test_level_does_not_depend_on_the_sample_rate(rate):
    for frequency in (100.0, 1000.0, 10_000.0):
        analyzer, levels = analyse(tone(frequency, -12, rate=rate), 31, rate=rate)
        assert levels[np.argmin(abs(analyzer.centres - frequency))] == pytest.approx(-12, abs=0.1)


@pytest.mark.parametrize("frequency", (41.3, 110.0, 440.0, 1234.5, 9876.0))
def test_peak_finds_the_exact_note(frequency):
    analyzer, _ = analyse(tone(frequency, -30))
    found, level = analyzer.peak()
    assert found == pytest.approx(frequency, abs=0.1)
    assert level == pytest.approx(-30, abs=0.15)


def test_tones_far_apart_stay_apart():
    _, levels = analyse(tone(100, -6) + tone(5000, -60))
    centres = band_centres(61)
    assert levels[np.argmin(abs(centres - 5000))] == pytest.approx(-60, abs=0.3)
    assert levels[np.argmin(abs(centres - 1000))] < -95


def test_pink_noise_is_flat():
    rng = np.random.default_rng(1)
    count = RATE * 40
    spectrum = np.fft.rfft(rng.standard_normal(count))
    spectrum /= np.sqrt(np.maximum(np.fft.rfftfreq(count, 1 / RATE), 1))
    noise = np.fft.irfft(spectrum)
    noise *= 0.1 / noise.std()
    analyzer = Analyzer(RATE, 31)
    power = []
    for start in range(0, count, 4096):
        analyzer.feed(np.column_stack([noise[start : start + 4096]] * 2))
        if start > RATE:
            power.append(10 ** (analyzer.levels() / 10))
    levels = 10 * np.log10(np.mean(power, axis=0))
    inner = levels[3:-1]  # below 40 Hz bands are widened to hold a whole tone
    assert np.ptp(inner) < 2.0


def test_opposite_channels_do_not_cancel_and_silence_is_silent():
    wave = tone(1000, -10)
    wave[:, 1] *= -1
    analyzer, levels = analyse(wave)
    assert levels.max() == pytest.approx(-10, abs=0.1)
    analyzer.feed(np.zeros((analyzer.length, 2)))
    assert analyzer.levels().max() == -140 and analyzer.peak() is None


def test_small_blocks_equal_one_large_block():
    wave = tone(777, -15)
    whole, levels = analyse(wave)
    parts = Analyzer(RATE, 61)
    for start in range(0, len(wave), 480):
        parts.feed(wave[start : start + 480])
    assert parts.levels() == pytest.approx(levels, abs=1e-6)
