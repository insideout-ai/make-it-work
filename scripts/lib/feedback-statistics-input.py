"""Read review evidence as data; never extract archive members or follow links."""
import hashlib
import io
import json
import pathlib
import stat
import sys
import zipfile
import zlib

LIMIT = 256 * 1024 * 1024
MEMBERS = 10000
DEPTH = 3
SUPPORTED = {'.jsonl', '.json', '.md', '.txt'}


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def read_inputs(inputs, recursive=False):
    result = {'version': 1, 'attachments': [], 'members': [], 'limitations': []}
    budget = [0, 0]

    def archive(raw, lineage, depth):
        if depth > DEPTH:
            raise ValueError('archive-depth-limit')
        found = []
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            names = set()
            for info in z.infolist():
                name = info.filename.replace('\\', '/')
                p = pathlib.PurePosixPath(name)
                mode = info.external_attr >> 16
                if not p.parts or p.is_absolute() or '..' in p.parts or ':' in p.parts[0] or stat.S_ISLNK(mode):
                    raise ValueError('unsafe-archive-member')
                if name in names:
                    raise ValueError('duplicate-archive-member')
                names.add(name)
                budget[0] += 1
                budget[1] += info.file_size
                if budget[0] > MEMBERS or budget[1] > LIMIT:
                    raise ValueError('archive-size-limit')
                if info.flag_bits & 1:
                    raise ValueError('encrypted-archive')
                if info.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
                    raise ValueError('unsupported-compression')
                if info.is_dir() or '__MACOSX' in p.parts:
                    continue
                suffix = p.suffix.lower()
                if suffix not in SUPPORTED and suffix != '.zip':
                    continue
                data = z.read(info)  # zipfile validates the CRC and supported compression.
                if suffix == '.zip':
                    found.extend(archive(data, lineage + [digest(data)], depth + 1))
                else:
                    found.append({'container': lineage[-1], 'lineage': lineage,
                                  'name': name, 'sha256': digest(data),
                                  'text': data.decode('utf-8-sig')})
        return found

    def regular(p):
        try:
            return stat.S_ISREG(p.lstat().st_mode)
        except OSError:
            return False

    def discover(folder):
        for p in sorted(folder.iterdir(), key=lambda p: p.name):
            if p.is_symlink():
                continue
            if regular(p) and p.suffix.lower() == '.zip':
                yield p
            elif recursive and p.is_dir():
                yield from discover(p)

    for supplied in inputs:
        p = pathlib.Path(supplied)
        try:
            if p.is_symlink():
                raise ValueError('input-symlink')
            paths = list(discover(p)) if p.is_dir() else [p]
        except (OSError, ValueError):
            result['limitations'].append('unreadable-input')
            continue
        for candidate in paths:
            if not regular(candidate):
                result['limitations'].append('unreadable-input')
                continue
            previous_budget = budget[:]
            try:
                if candidate.stat().st_size > LIMIT:
                    raise ValueError('input-size-limit')
                raw = candidate.read_bytes()
                h = digest(raw)
                result['attachments'].append(h)
                suffix = candidate.suffix.lower()
                if suffix == '.zip':
                    result['members'].extend(archive(raw, [h], 0))
                elif suffix in SUPPORTED:
                    result['members'].append({'container': h, 'lineage': [h],
                                              'name': candidate.name, 'sha256': h,
                                              'text': raw.decode('utf-8-sig')})
                else:
                    result['limitations'].append('unsupported-input')
            except (OSError, ValueError, zipfile.BadZipFile, RuntimeError, NotImplementedError, zlib.error):
                budget[:] = previous_budget
                result['limitations'].append('unreadable-archive-or-text')
    return result


if __name__ == '__main__':
    request = json.load(sys.stdin)
    json.dump(read_inputs(request['inputs'], request.get('recursive', False)), sys.stdout)
