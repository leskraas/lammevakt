def is_whole_jpeg(data):
    """Follow the parts to the start of the image data, and look for the end
    marker after it. Searching the whole file would find the end of the small
    preview many cameras put in the head. Bytes after the end are fine."""
    if data[:2] != b"\xff\xd8":
        return False
    at = 2
    for _ in range(10_000):  # far more than a picture has: a file of parts would stop every camera
        if at + 4 > len(data) or data[at] != 0xFF:
            return False
        marker = data[at + 1]
        if marker == 0xFF:  # padding before a marker
            at += 1
            continue
        if marker == 0xD9:  # the end, before any image data
            return False
        after = at + 2 + int.from_bytes(data[at + 2 : at + 4])
        if marker == 0xDA:  # the image data starts after this part
            return data.find(b"\xff\xd9", after) != -1
        at = after
    return False
