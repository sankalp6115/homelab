from pathlib import Path


def strip_embedded_art(file_path: Path) -> bool:
    """
    Remove embedded cover art (APIC / pictures / covr) from an audio file in-place.
    Returns True if embedded art was found and removed, False if none existed.
    """
    suffix = file_path.suffix.lower()
    try:
        if suffix == ".mp3":
            from mutagen.mp3 import MP3
            from mutagen.id3 import ID3
            audio = MP3(file_path, ID3=ID3)
            if audio.tags and any(k.startswith("APIC") for k in audio.tags.keys()):
                audio.tags.delall("APIC")
                audio.save()
                return True
            return False

        if suffix == ".wav":
            from mutagen.wave import WAVE
            audio = WAVE(file_path)
            if audio.tags and any(k.startswith("APIC") for k in audio.tags.keys()):
                audio.tags.delall("APIC")
                audio.save()
                return True
            return False

        if suffix == ".flac":
            from mutagen.flac import FLAC
            audio = FLAC(file_path)
            if audio.pictures:
                audio.clear_pictures()
                audio.save()
                return True
            return False

        if suffix in (".m4a", ".mp4"):
            from mutagen.mp4 import MP4
            audio = MP4(file_path)
            if audio.tags and "covr" in audio.tags:
                del audio.tags["covr"]
                audio.save()
                return True
            return False

        if suffix == ".ogg":
            from mutagen.oggvorbis import OggVorbis
            audio = OggVorbis(file_path)
            if "metadata_block_picture" in audio:
                del audio["metadata_block_picture"]
                audio.save()
                return True
            return False
    except Exception:
        return False

    return False
