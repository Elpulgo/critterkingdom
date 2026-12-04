# Critter Kingdom developer commands. Run `make` on its own to list them.

GO ?= go
# Build tags, for example TAGS=debug for the debug overlay.
TAGS ?=
# Arguments for the desktop game, for example ARGS=-pad for the touch pad or
# ARGS='-map meadow' to start on another map.
ARGS ?=
PORT ?= 8080
# Inkscape 1.x for make art, a name on PATH or a path, for example
# INKSCAPE=/Applications/Inkscape.app/Contents/MacOS/inkscape on a Mac.
INKSCAPE ?= inkscape
# Extra arguments for make art, for example ART_ARGS=-force to export everything.
ART_ARGS ?=
# ffmpeg with libvorbis for make audio, a name on PATH or a path.
FFMPEG ?= ffmpeg

WEB_OUT := build/web
LDFLAGS := -s -w
# The size budget check: every file of the browser bundle gzipped, against
# the budget in tools/size/budget.
SIZE = $(GO) run ./tools/size -dir $(WEB_OUT)

.PHONY: help run build serve web size art artopt audio test check clean

help: ## List the commands
	@grep -E '^[a-z]+:.*## ' $(MAKEFILE_LIST) | awk 'BEGIN { FS = ":.*## " } { printf "  make %-6s %s\n", $$1, $$2 }'

run: ## Play on the desktop (TAGS=debug for the overlay, ARGS=-pad for the touch pad)
	$(GO) run -tags '$(TAGS)' ./cmd/game $(ARGS)

build: ## Build the desktop game into build/
	$(GO) build -tags '$(TAGS)' -trimpath -o build/critterkingdom ./cmd/game

serve: ## Serve the browser build, rebuilt on every reload
	@echo "Open http://localhost:$(PORT)/web/ here, or this computer's IP address instead of localhost on a tablet."
	$(GO) tool wasmserve -http :$(PORT) -tags '$(TAGS)' ./cmd/game

web: ## Build the browser bundle (main.wasm plus assets.pack) into build/web and check its size
	@mkdir -p $(WEB_OUT)
	GOOS=js GOARCH=wasm $(GO) build -tags 'packassets $(TAGS)' -trimpath -ldflags '$(LDFLAGS)' -o $(WEB_OUT)/main.wasm ./cmd/game
	$(GO) run ./tools/pack -src assets -out $(WEB_OUT)/assets.pack
	cp -R web/. $(WEB_OUT)/
	rm -f $(WEB_OUT)/*_test.go
	cp "$$($(GO) env GOROOT)/lib/wasm/wasm_exec.js" $(WEB_OUT)/
	sed -e "s/__WASM_SIZE__/$$(wc -c < $(WEB_OUT)/main.wasm | tr -d ' ')/" \
		-e "s/__ASSETS_SIZE__/$$(wc -c < $(WEB_OUT)/assets.pack | tr -d ' ')/" \
		web/index.html > $(WEB_OUT)/index.html
	@if grep -q '__' $(WEB_OUT)/index.html; then echo "$(WEB_OUT)/index.html still has a __ placeholder"; exit 1; fi
	@echo "$(WEB_OUT)/main.wasm is $$(wc -c < $(WEB_OUT)/main.wasm | tr -d ' ') bytes, $(WEB_OUT)/assets.pack $$(wc -c < $(WEB_OUT)/assets.pack | tr -d ' ') bytes"
	$(SIZE)

size: ## Check build/web against the 15 MB gzip budget (fails over it)
	$(SIZE)

art: ## Export changed drawings in assets-src/ to PNG and part JSON (needs Inkscape)
	$(GO) run ./tools/art -inkscape '$(INKSCAPE)' $(ART_ARGS)

artopt: ## Shrink the PNGs already in assets/ and (lossless) web/icons/
	$(GO) run ./tools/art -optimize assets
	$(GO) run ./tools/art -optimize -lossless web/icons

audio: ## Render every sound to OGG in assets/audio/ (needs ffmpeg)
	$(GO) run ./tools/audio -ffmpeg '$(FFMPEG)'

test: ## Run the tests
	$(GO) test ./...

check: ## Formatting, go.mod, vet for desktop and browser (embedded and packed assets), and tests
	@unformatted="$$(gofmt -l .)"; if [ -n "$$unformatted" ]; then echo "gofmt needed:"; echo "$$unformatted"; exit 1; fi
	$(GO) mod tidy -diff
	$(GO) vet ./...
	$(GO) vet -tags debug ./...
	GOOS=js GOARCH=wasm $(GO) vet ./...
	GOOS=js GOARCH=wasm $(GO) vet -tags debug ./...
	GOOS=js GOARCH=wasm $(GO) vet -tags packassets ./...
	$(GO) test ./...
	$(GO) test -tags packassets ./assets

clean: ## Remove build output
	rm -rf build
