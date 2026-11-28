#!/usr/bin/env bash
# Runs idf.py for this firmware with the pinned ESP-IDF that mosaico-BotStation's
# bootstrap installs (the only toolchain verified for the ESP32-S31 preview target).
# Usage: ./idf.sh build | ./idf.sh -p /dev/cu.usbmodemXXXX flash monitor
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="${AWAS_IDF_ROOT:-$here/../../../mosaico-BotStation}"
root="$(cd "$root" && pwd)"
export IDF_PATH="$root/.tools/esp-idf"
export IDF_TOOLS_PATH="$root/.tools/espressif"
export ESP_IDF_VERSION="6.2.0"
export IDF_SKIP_CHECK_SUBMODULES=1
export IDF_COMPONENT_CACHE_PATH="$root/.tools/component-cache"
export IDF_COMPONENT_CONSTRAINT_FILES="$root/scripts/component-constraints.txt"
python_bins=("$IDF_TOOLS_PATH"/python_env/idf6.2_py*_env/bin/python)
compiler_bin="$IDF_TOOLS_PATH/tools/riscv32-esp-elf/esp-16.1.0_20260609/riscv32-esp-elf/bin"
configdep_bin="$IDF_TOOLS_PATH/tools/esp-idf-configdep/0.2.3/esp-idf-configdep-0.2.3/bin"
[[ -x "${python_bins[0]}" && -d "$compiler_bin" ]] || { echo "Run bootstrap in $root first." >&2; exit 1; }
export IDF_PYTHON_ENV_PATH="$(dirname "$(dirname "${python_bins[0]}")")"
export ESP_ROM_ELF_DIR="$IDF_TOOLS_PATH/tools/esp-rom-elfs/20260528"
export PATH="$IDF_PYTHON_ENV_PATH/bin:$compiler_bin:$configdep_bin:$PATH"
cd "$here"
exec "${python_bins[0]}" "$IDF_PATH/tools/idf.py" "$@"
