cmake_minimum_required(VERSION 3.16)

include($ENV{IDF_PATH}/tools/cmake/project.cmake)
# Build only the components this app uses; the pinned ESP-IDF skips test submodules.
idf_build_set_property(MINIMAL_BUILD ON)
project(awas_device)
