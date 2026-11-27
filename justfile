# India Runs on FOSS task runner. Recipes are added as each stage lands.

set shell := ["bash", "-uc"]

# List recipes
default:
    @just --list

# Install npm dependencies
install:
    npm install

# Run all tests
test:
    node --test "test/**/*.test.js"

# Check every data file and the links between them
check-data dir="data":
    node lib/data.js {{dir}}

# Serve with live reload
serve:
    npx eleventy --serve

# Build the site into _site
build:
    npx eleventy
