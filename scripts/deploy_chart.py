"""Install one immutable static chart release on the existing WaveKB origin."""

import hashlib
import io
import os
import re
import shlex
import shutil
import signal
import stat
import subprocess
import sys
import tarfile
import tempfile
import time
import zipfile
from pathlib import Path, PurePosixPath


ROOT = Path('/srv/wavekb-chart')
HOST = 'chart.wavekb.com'
SHA = re.compile(r'[0-9a-f]{40}')
FILES = set('''_headers academy-city-watermark.png drawing_favbar.js LICENSE NOTICE SOURCE.txt SOURCE.zip
THIRD_PARTY_NOTICES.md TRADEMARK.md wavekb_bridge.js wavekb-chart-state.js wavekb-config.js wavekb-dxy-feed.js
wavekb-market-controls.js wavekb-market.css wavekb-market.html wavekb-market.js wavekb-period-menu.js
wavekb-periods.js wavekb-reference-feeds.js wavekb-reference-markets.js wavekb-vela.bundle.js
licenses/Apache-2.0.txt licenses/MIT-lightweight-charts-drawing.txt licenses/NOTICE-klinecharts.txt
licenses/NOTICE-vela.txt web/feeds_web.js'''.split())
LIMIT = 32 * 1024 * 1024


def rewrite_site(source, old, new):
    if not all(SHA.fullmatch(sha) for sha in (old, new)):
        raise ValueError('Malformed chart versions')
    words = shlex.shlex(source, posix=True, punctuation_chars='{};')
    words.whitespace_split = True
    statement, depth, sites, public_roots = [], 0, 0, 0
    for word in (token for part in words for token in (list(part) if re.fullmatch(r'[{};]+', part) else [part])):
        if word == '{':
            if depth == 0:
                if statement != ['server']:
                    raise ValueError('Expected a dedicated chart virtual host')
                name = None
            depth += 1
        elif word == '}':
            depth -= 1
            if depth == 0:
                if name != HOST:
                    raise ValueError('The Nginx file must serve only the chart site')
                sites += 1
        elif word == ';':
            if depth < 1 or not statement or statement[0] in ('include', 'alias'):
                raise ValueError('Unexpected directive in the isolated chart site')
            if statement[0] == 'server_name':
                if depth != 1 or name is not None or statement[1:] != [HOST]:
                    raise ValueError('The Nginx file must serve only the chart site')
                name = HOST
            if statement[0] == 'root':
                if depth == 1 and statement[1:] == [(ROOT / 'releases' / old).as_posix()]:
                    public_roots += 1
                elif statement[1:] != [(ROOT / 'acme').as_posix()]:
                    raise ValueError('Unexpected chart root directory')
        else:
            statement.append(word)
            continue
        statement.clear()
    if depth or statement or not sites or public_roots != 1:
        raise ValueError('The Nginx file must serve only the chart site')
    updated, count = re.subn(r'(?m)^(\s*root[ \t]+/srv/wavekb-chart/releases/)' + old + r'([ \t]*;[ \t]*\r?$)',
                             lambda match: match[1] + new + match[2], source)
    if count != 1 or len(re.findall(r'(?m)^\s*root[ \t]+/srv/wavekb-chart/releases/', source)) != 1:
        raise ValueError('The active chart root did not match the verified version')
    return updated


def replace_config(config, text):
    original = config.stat()
    descriptor, name = tempfile.mkstemp(prefix='.wavekb-chart-', dir=config.parent)
    temporary = Path(name)
    try:
        with os.fdopen(descriptor, 'w', encoding='utf-8', newline='') as handle:
            handle.write(text)
            handle.flush()
            os.fsync(handle.fileno())
        temporary.chmod(stat.S_IMODE(original.st_mode))
        if hasattr(os, 'chown'):
            os.chown(temporary, original.st_uid, original.st_gid)
        temporary.replace(config)
    finally:
        temporary.unlink(missing_ok=True)


def activate(config, original, new, old_version, new_version, reload, verify):
    if config.read_bytes().decode('utf-8') != original:
        raise RuntimeError('The chart configuration changed before activation')
    try:
        replace_config(config, new)
        reload()
        verify(new_version)
    except BaseException:
        signals = [signal.SIGTERM, signal.SIGINT] + ([signal.SIGHUP] if hasattr(signal, 'SIGHUP') else [])
        handlers = {kind: signal.signal(kind, signal.SIG_IGN) for kind in signals}
        try:
            if config.read_bytes() == new.encode('utf-8'):
                replace_config(config, original)
                reload()
                verify(old_version)
                print('Restored and verified the previous chart release.', flush=True)
        finally:
            for kind, handler in handlers.items():
                signal.signal(kind, handler)
        raise


def chart_config():
    dump = subprocess.check_output(['/usr/sbin/nginx', '-T'], text=True, encoding='utf-8')
    parts = re.split(r'(?m)^# configuration file (/etc/nginx/[^:\n]+):\s*$', dump)
    matches = [Path(name).resolve(strict=True) for name, text in zip(parts[1::2], parts[2::2])
               if re.search(r'(?m)^\s*server_name\s+chart\.wavekb\.com\s*;', text)]
    if len(matches) != 1 or matches[0].parent not in {Path('/etc/nginx') / item for item in ('conf.d', 'sites-enabled', 'sites-available')}:
        raise RuntimeError('Could not resolve precisely one existing WaveKB chart virtual host')
    return matches[0]


def stage(archive, folder, sha):
    files, size = set(), 0
    with tarfile.open(fileobj=io.BytesIO(archive), mode='r:gz') as bundle:
        for item in bundle:
            relative = PurePosixPath(item.name)
            if item.isdir() and relative in {PurePosixPath('.'), PurePosixPath('web'), PurePosixPath('licenses')}:
                continue
            if not item.isfile() or str(relative) not in FILES:
                raise ValueError('Unexpected file path or type in chart archive')
            destination = folder / str(relative)
            size += item.size
            if len(files) >= 40 or size > LIMIT or item.size <= 0:
                raise ValueError('Unexpected size in chart archive')
            destination.parent.mkdir(parents=True, exist_ok=True)
            with bundle.extractfile(item) as body, destination.open('xb') as output:
                shutil.copyfileobj(body, output)
            destination.chmod(0o644)
            files.add(str(relative))
    if files != FILES:
        raise ValueError('The isolated release is missing chart or license assets')
    if f'Build commit: {sha}' not in (folder / 'SOURCE.txt').read_text(encoding='utf-8').splitlines():
        raise ValueError('Chart source and release version do not match')
    with zipfile.ZipFile(folder / 'SOURCE.zip') as source:
        if source.comment != sha.encode('ascii'):
            raise ValueError('The corresponding source archive does not match the chart commit')
    config = (folder / 'wavekb-config.js').read_text(encoding='utf-8')
    if 'window.WaveKBPublicSourcesOnly = true;' not in config or 'window.WaveKBParentOrigin = "https://wavekb.com";' not in config:
        raise ValueError('The archive was not built for the approved public origin')
    folder.chmod(0o755)


def fetch(path, *, headers=False, head=False):
    options = ['--head'] if head else ['--include'] if headers else []
    return subprocess.check_output(['curl', '--fail', '--silent', '--show-error', '--max-time', '12',
                                    *options, '--resolve', f'{HOST}:443:127.0.0.1', f'https://{HOST}/{path}'],
                                   text=True, encoding='utf-8')


def verify(sha, is_candidate=False):
    for _ in range(8):
        try:
            if f'Build commit: {sha}' in fetch('SOURCE.txt').splitlines():
                break
        except subprocess.CalledProcessError:
            pass
        time.sleep(0.5)
    else:
        raise RuntimeError('The chart HTTPS origin did not serve the expected release')
    if is_candidate:
        response = fetch('wavekb-market.html', headers=True)
        headers, _, html = response.replace('\r\n', '\n').partition('\n\n')
        if not re.match(r'HTTP/\S+ 200\b', headers) or 'content-security-policy: frame-ancestors https://wavekb.com' not in headers.lower().splitlines():
            raise RuntimeError('The live chart frame policy was not verified')
        if f'wavekb-reference-markets.js?v={sha[:12]}' not in html:
            raise RuntimeError('The chart HTML does not load the approved reference catalog')
        config = fetch(f'wavekb-config.js?v={sha[:12]}')
        if 'window.WaveKBPublicSourcesOnly = true;' not in config or 'window.WaveKBParentOrigin = "https://wavekb.com";' not in config:
            raise RuntimeError('The live configuration does not restrict unapproved data sources')
        for path in ('SOURCE.zip', 'wavekb-vela.bundle.js', 'wavekb-reference-markets.js', 'wavekb-reference-feeds.js', 'wavekb-dxy-feed.js'):
            if not re.match(r'HTTP/\S+ 200\b', fetch(path, head=True)):
                raise RuntimeError(f'Missing public chart asset: {path}')


def reload_nginx():
    subprocess.run(['/usr/sbin/nginx', '-t', '-q'], check=True)
    subprocess.run(['/usr/bin/systemctl', 'reload', 'nginx'], check=True)


def main(archive, digest, previous, candidate):
    from fcntl import LOCK_EX, flock

    if not all(SHA.fullmatch(value) for value in (previous, candidate)) or not re.fullmatch(r'[0-9a-f]{64}', digest):
        raise ValueError('Malformed chart release identity')
    with archive.open('rb') as uploaded:
        payload = uploaded.read(LIMIT + 1)
    if len(payload) > LIMIT or hashlib.sha256(payload).hexdigest() != digest:
        raise ValueError('Chart upload checksum did not match')
    os.umask(0o022)
    with (ROOT / '.release.lock').open('a') as lock:
        flock(lock, LOCK_EX)
        config = chart_config()
        original = config.read_bytes().decode('utf-8')
        if previous == candidate:
            rewrite_site(original, candidate, candidate)
            verify(candidate, True)
            return
        new = rewrite_site(original, previous, candidate)
        verify(previous)
        release_dir = ROOT / 'releases'
        target = release_dir / candidate
        with tempfile.TemporaryDirectory(prefix='.wavekb-stage-', dir=release_dir) as temporary:
            staged = Path(temporary) / 'release'
            staged.mkdir()
            stage(payload, staged, candidate)
            if target.exists() or target.is_symlink():
                if target.is_symlink() or not target.is_dir() or any(
                    not (target / file).is_file() or (target / file).is_symlink() or
                    (target / file).read_bytes() != (staged / file).read_bytes() for file in FILES
                ) or {file.relative_to(target).as_posix() for file in target.rglob('*') if not file.is_dir()} != FILES:
                    raise FileExistsError('Conflicting immutable chart release directory')
            else:
                staged.rename(target)
        with tempfile.NamedTemporaryFile(prefix=f'nginx-before-{candidate[:12]}-', suffix='.conf', dir=ROOT,
                                         delete=False) as backup:
            backup.write(original.encode('utf-8'))
            backup.flush()
            os.fsync(backup.fileno())
        activate(config, original, new, previous, candidate, reload_nginx,
                 lambda version: verify(version, version == candidate))
        print(f'Verified public chart {candidate}; prior root {previous} retained.', flush=True)


def interrupt(*_args):
    raise InterruptedError('Chart release interrupted')


if __name__ == '__main__':
    signal.signal(signal.SIGTERM, interrupt)
    signal.signal(signal.SIGHUP, interrupt)
    main(Path(sys.argv[1]), *sys.argv[2:])
