"""How soon the panel is back on its Wi-Fi after the router, and what looking for it costs the hotspot.

The real core_wifi.h, core_hotspot.h and core_http.h against a simulated router,
radio and phone (tests/wifi_return_test.cpp says what is assumed about them).
"""
import argparse
from pathlib import Path
import subprocess
import tempfile

from check_module_elf import ROOT, compiler_environment

SKETCH = ROOT / 'firmware/patternflow'
REAL = ('net_config.h', 'src/core_shared.h', 'src/core_wifi.h', 'src/core_hotspot.h', 'src/core_http.h',
        'src/core_send.h', 'src/core_build.h', 'src/core_bus.h', 'src/core_banner.h', 'src/core_mount.h',
        'src/core_net_maintenance.h')
SUPPLIED = ('Arduino.h', 'WiFi.h', 'WiFiUdp.h', 'Preferences.h', 'esp_wifi.h', 'esp_ota_ops.h', 'pgmspace.h',
            'lwip/sockets.h', 'src/core_encoders.h', 'src/core_loop_sync.h', 'src/theme_index.h',
            'src/webserver/WebServer.h')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sanitize', action='store_true')
    args = parser.parse_args()
    compiler, env = compiler_environment()
    with tempfile.TemporaryDirectory(prefix='patternflow-wifi-return-') as directory:
        work = Path(directory)
        # Laid out like the sketch, so "../net_config.h" resolves. A panel's own
        # patternflow_secrets.h stays behind: these are the shipped defaults.
        for name in REAL + SUPPLIED:
            (work / name).parent.mkdir(parents=True, exist_ok=True)
        for name in REAL:
            (work / name).write_bytes((SKETCH / name).read_bytes())
        for name in SUPPLIED:
            (work / name).write_text('// Supplied by wifi_return_test.cpp\n')
        (work / 'config.h').write_text('#include "net_config.h"\n')
        source = ROOT / 'firmware/toolchain/tests/wifi_return_test.cpp'
        exe = work / ('wifi_return_test.exe' if Path(compiler).suffix.lower() == '.exe' else 'wifi_return_test')
        if Path(compiler).stem.lower() == 'cl':
            if args.sanitize:
                raise SystemExit('--sanitize requires GCC or Clang')
            command = [compiler, '/nologo', '/std:c++20', '/EHsc', '/O2', '/W4', '/WX', '/utf-8',
                       f'/I{work}', str(source), f'/Fe:{exe}']
        else:
            command = [compiler, '-std=c++20', '-O2', '-Wall', '-Wextra', '-Werror',
                       f'-I{work}', str(source), '-o', str(exe)]
            if args.sanitize:
                command += ['-fsanitize=address,undefined', '-fno-omit-frame-pointer']
        subprocess.run(command, cwd=work, env=env, check=True)

        def run(*arguments):
            done = subprocess.run([str(exe), *arguments], cwd=work, env=env, stdout=subprocess.PIPE, text=True)
            if done.returncode:
                raise SystemExit(f'wifi return, {" ".join(arguments)}: {done.stdout.strip()} (exit {done.returncode})')
            return done.stdout.strip()

        # One power-on per run: the headers keep their state in globals.
        print('wifi return: ' + '; '.join(run(name) for name in run().split()))


if __name__ == '__main__':
    main()
