"""Computers leave and come back to the RTP-MIDI transport, on the AppleMIDI library it ships.

The library is PlatformIO's download, so this needs a build of the Audio or the
MIDI edition first. Without one it says so and passes; --require fails instead.
"""
import argparse
from pathlib import Path
import subprocess
import tempfile

from check_module_elf import ROOT, compiler_environment

LIBRARIES = ROOT / 'firmware/patternflow/.pio/libdeps'


def libraries():
    for environment in sorted(LIBRARIES.glob('*')):
        folders = [environment / 'AppleMIDI/src', environment / 'MIDI Library/src']
        if all(folder.is_dir() for folder in folders):
            return folders
    return None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sanitize', action='store_true')
    parser.add_argument('--require', action='store_true', help='fail when the library is not there')
    args = parser.parse_args()
    found = libraries()
    if not found:
        message = f'no AppleMIDI under {LIBRARIES.relative_to(ROOT)}: build the audio edition first'
        if args.require:
            raise SystemExit(message)
        print('SKIPPED:', message)
        return
    compiler, env = compiler_environment()
    with tempfile.TemporaryDirectory(prefix='patternflow-midi-sessions-') as directory:
        work = Path(directory)
        for name in ('features/midi/core_midi.h', 'features/midi/core_midi_rtp.h',
                     'features/midi/midi_queue.h', 'features/midi/midi_sessions.h',
                     'src/core_bus.h', 'src/core_shared.h'):
            dest = work / name
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes((ROOT / 'firmware/patternflow' / name).read_bytes())
        for name in ('Arduino.h', 'ESPmDNS.h', 'IPAddress.h', 'Preferences.h', 'WiFi.h', 'WiFiUdp.h',
                     'esp_heap_caps.h', 'src/core_encoders.h', 'src/core_wifi.h'):
            (work / name).write_text('// Hardware supplied by midi_sessions_test.cpp\n')
        source = ROOT / 'firmware/toolchain/tests/midi_sessions_test.cpp'
        exe = work / ('test.exe' if Path(compiler).suffix.lower() == '.exe' else 'test')
        if Path(compiler).stem.lower() == 'cl':
            if args.sanitize:
                raise SystemExit('--sanitize requires GCC or Clang')
            command = [compiler, '/nologo', '/std:c++17', '/EHsc', '/O2', '/W4', '/WX', '/utf-8',
                       '/DARDUINO=10819', '/DWIN32', '/D_CRT_SECURE_NO_WARNINGS', f'/I{work}',
                       *(part for folder in found for part in ('/external:I', str(folder))),
                       '/external:W0', str(source), f'/Fe:{exe}']
        else:
            command = [compiler, '-std=gnu++17', '-O2', '-Wall', '-Wextra', '-Werror', '-DARDUINO=10819',
                       f'-I{work}', *(part for folder in found for part in ('-isystem', str(folder))),
                       str(source), '-o', str(exe)]
            if args.sanitize:
                command += ['-fsanitize=address,undefined', '-fno-omit-frame-pointer']
        subprocess.run(command, cwd=work, env=env, check=True)
        subprocess.run([str(exe)], cwd=work, env=env, check=True)


if __name__ == '__main__':
    main()
