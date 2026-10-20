(function (root) {
  class CaptionOverlay {
    constructor() {
      this.host = document.createElement("section");
      this.host.id = "yr-caption-host";
      this.host.innerHTML = `
        <div class="yr-toolbar">
          <span class="yr-drag-handle" title="Drag captions to move them">⠿ Drag</span>
          <span class="yr-title">YouTube Immersion</span>
          <select class="yr-track" aria-label="Japanese caption track"></select>
          <span class="yr-known-percent" title="Known-word coverage for the selected caption track" hidden></span>
          <button class="yr-furigana-toggle" type="button" aria-pressed="false">Furigana: Off</button>
          <label class="yr-range-control" title="Caption font size"><span>Text</span><input class="yr-font-size" type="range" min="70" max="160" step="10" value="100" aria-label="Caption font size"></label>
          <label class="yr-range-control" title="Caption background opacity"><span>BG</span><input class="yr-background-opacity" type="range" min="0" max="100" step="10" value="80" aria-label="Caption background opacity"></label>
          <button class="yr-view-toggle" type="button" aria-pressed="false">Side captions</button>
          <button class="yr-reader-toggle" type="button" aria-pressed="false">Caption screen + PiP</button>
          <button class="yr-hide-toolbar" type="button" title="Hide the caption controls">Hide controls</button>
          <button class="yr-collapse" type="button" aria-label="Collapse caption panel">−</button>
        </div>
        <button class="yr-show-toolbar" type="button" hidden>Controls</button>
        <div class="yr-caption" aria-live="polite"></div>
        <div class="yr-side-captions" aria-label="Scrollable video captions" hidden></div>
        <div class="yr-status"></div>
        <div class="yr-word-card" hidden></div>`;
      this.caption = this.host.querySelector(".yr-caption");
      this.toolbar = this.host.querySelector(".yr-toolbar");
      this.status = this.host.querySelector(".yr-status");
      this.track = this.host.querySelector(".yr-track");
      this.knownPercent = this.host.querySelector(".yr-known-percent");
      this.furiganaToggle = this.host.querySelector(".yr-furigana-toggle");
      this.fontSize = this.host.querySelector(".yr-font-size");
      this.backgroundOpacity = this.host.querySelector(".yr-background-opacity");
      this.viewToggle = this.host.querySelector(".yr-view-toggle");
      this.readerToggle = this.host.querySelector(".yr-reader-toggle");
      this.sideCaptions = this.host.querySelector(".yr-side-captions");
      this.hideToolbar = this.host.querySelector(".yr-hide-toolbar");
      this.showToolbar = this.host.querySelector(".yr-show-toolbar");
      this.collapseButton = this.host.querySelector(".yr-collapse");
      this.wordCard = this.host.querySelector(".yr-word-card");
      this.position = null;
      this.viewMode = "floating";
      this.readerMode = false;
      this.lastVideo = null;
      this.currentTimelineStart = null;
      this.dragState = null;
      this.onPositionChange = null;
      this.collapseButton.addEventListener("click", (event) => {
        const collapsed = this.host.classList.toggle("yr-collapsed");
        event.currentTarget.textContent = collapsed ? "+" : "−";
      });
      this.toolbar.addEventListener("pointerdown", (event) => this.startDrag(event));
      this.toolbar.addEventListener("pointermove", (event) => this.moveDrag(event));
      this.toolbar.addEventListener("pointerup", (event) => this.endDrag(event));
      this.toolbar.addEventListener("pointercancel", (event) => this.endDrag(event));
      window.addEventListener("resize", () => {
        if (this.viewMode === "side") this.setSideAnchor(this.lastVideo);
        else this.setPosition(this.position);
        this.applyAppearance(this.fontSize.value, this.backgroundOpacity.value);
      });
      document.documentElement.appendChild(this.host);
    }

    setTracks(tracks, selectedUrl, onChange) {
      this.track.replaceChildren();
      for (const item of tracks) {
        const option = document.createElement("option");
        option.value = item.baseUrl;
        option.textContent = `${item.name}${item.kind === "asr" ? " (auto)" : ""}`;
        option.selected = item.baseUrl === selectedUrl;
        this.track.appendChild(option);
      }
      this.track.disabled = tracks.length < 2;
      this.track.onchange = () => onChange(this.track.value);
    }

    setLayout(shorts) {
      this.host.classList.toggle("yr-shorts", Boolean(shorts));
      this.setPosition(this.position);
      this.applyAppearance(this.fontSize.value, this.backgroundOpacity.value);
    }

    setCaption(text) {
      if (this.caption.textContent !== text) this.caption.textContent = text;
      this.queueKeepOnScreen();
    }

    setCaptionTokens(tokens, cacheReady, onClick, showFurigana = false) {
      this.caption.replaceChildren();
      for (const token of tokens) {
        if (!token.vocabulary) {
          this.caption.append(document.createTextNode(token.surface));
          continue;
        }
        const span = document.createElement("button");
        span.type = "button";
        span.className = "yr-word";
        if (token.studying) span.classList.add("yr-studying");
        else if (cacheReady && !token.known) span.classList.add("yr-unknown");
        else if (cacheReady && token.known) span.classList.add("yr-known");
        if (showFurigana && /\p{Script=Han}/u.test(token.surface) && token.reading) {
          const ruby = document.createElement("ruby");
          const surface = document.createElement("span");
          const reading = document.createElement("rt");
          surface.textContent = token.surface;
          reading.textContent = token.reading;
          ruby.append(surface, reading);
          span.append(ruby);
        } else {
          span.textContent = token.surface;
        }
        span.title = `${token.base} · ${token.reading} · click for details`;
        span.setAttribute("aria-label", `${token.surface}, dictionary form ${token.base}, click for details`);
        span.addEventListener("click", () => onClick(token));
        this.caption.append(span);
      }
      this.queueKeepOnScreen();
    }

    setStatus(message, isError = false) {
      this.status.textContent = message;
      this.status.classList.toggle("yr-error", isError);
      this.queueKeepOnScreen();
    }

    setFurigana(enabled, onToggle) {
      this.furiganaToggle.textContent = `Furigana: ${enabled ? "On" : "Off"}`;
      this.furiganaToggle.setAttribute("aria-pressed", String(Boolean(enabled)));
      this.furiganaToggle.classList.toggle("yr-active", Boolean(enabled));
      this.furiganaToggle.onclick = () => onToggle(!enabled);
    }

    setAppearance(fontScale, backgroundOpacity, onChange) {
      const savedFontScale = Number(fontScale);
      const savedOpacity = Number(backgroundOpacity);
      this.fontSize.value = String(Math.min(160, Math.max(70, Number.isFinite(savedFontScale) ? savedFontScale : 100)));
      this.backgroundOpacity.value = String(Math.min(100, Math.max(0, Number.isFinite(savedOpacity) ? savedOpacity : 82)));
      const apply = () => this.applyAppearance(this.fontSize.value, this.backgroundOpacity.value);
      const save = () => onChange(Number(this.fontSize.value), Number(this.backgroundOpacity.value));
      this.fontSize.oninput = apply;
      this.backgroundOpacity.oninput = apply;
      this.fontSize.onchange = save;
      this.backgroundOpacity.onchange = save;
      apply();
    }

    applyAppearance(fontScale, backgroundOpacity) {
      const shorts = this.host.classList.contains("yr-shorts");
      const baseSize = shorts
        ? Math.min(30, Math.max(19, innerWidth * .025))
        : Math.min(38, Math.max(22, innerWidth * .03));
      const requestedScale = Number(fontScale);
      const requestedOpacity = Number(backgroundOpacity);
      const scale = Math.min(160, Math.max(70, Number.isFinite(requestedScale) ? requestedScale : 100)) / 100;
      const opacity = Math.min(100, Math.max(0, Number.isFinite(requestedOpacity) ? requestedOpacity : 82)) / 100;
      this.caption.style.fontSize = `${baseSize * scale}px`;
      this.caption.style.backgroundColor = `rgba(8, 8, 8, ${opacity})`;
      this.host.style.setProperty("--yr-side-font-size", `${15 * scale}px`);
      this.host.style.setProperty("--yr-side-opacity", String(opacity));
      this.queueKeepOnScreen();
    }

    setToolbarHidden(hidden, onToggle) {
      this.host.classList.toggle("yr-toolbar-hidden", Boolean(hidden));
      this.showToolbar.hidden = !hidden;
      this.hideToolbar.onclick = () => onToggle(true);
      this.showToolbar.onclick = () => onToggle(false);
      this.queueKeepOnScreen();
    }

    setDragHandler(onPositionChange) {
      this.onPositionChange = onPositionChange;
    }

    setPanelHandlers(onViewMode, onReaderMode) {
      this.viewToggle.onclick = () => onViewMode(this.viewMode === "side" ? "floating" : "side");
      this.readerToggle.onclick = () => onReaderMode(!this.readerMode);
    }

    setViewMode(mode, onToggle) {
      this.viewMode = mode === "side" ? "side" : "floating";
      const side = this.viewMode === "side";
      this.host.classList.toggle("yr-side-view", side);
      this.sideCaptions.hidden = !side;
      this.viewToggle.textContent = side ? "Floating captions" : "Side captions";
      this.viewToggle.setAttribute("aria-pressed", String(side));
      this.viewToggle.onclick = () => onToggle(side ? "floating" : "side");
      this.wordCard.hidden = true;
      if (side) {
        this.setSideAnchor(this.lastVideo);
      } else {
        this.host.style.removeProperty("width");
        this.host.style.removeProperty("height");
        this.setPosition(this.position);
      }
    }

    setReaderMode(enabled, onToggle) {
      this.readerMode = Boolean(enabled);
      if (this.readerMode) {
        this.host.classList.remove("yr-collapsed");
        this.collapseButton.textContent = "−";
      }
      this.host.classList.toggle("yr-caption-screen", this.readerMode);
      this.readerToggle.textContent = this.readerMode ? "Exit caption screen" : "Caption screen + PiP";
      this.readerToggle.setAttribute("aria-pressed", String(this.readerMode));
      this.readerToggle.onclick = () => onToggle(!this.readerMode);
      if (!this.readerMode && this.viewMode === "side") this.setSideAnchor(this.lastVideo);
    }

    setCaptionTimeline(items, onSeek, showFurigana = false, onWordClick = null, cacheReady = false) {
      this.sideCaptions.replaceChildren();
      this.currentTimelineStart = null;
      for (const item of items || []) {
        const row = document.createElement("div");
        row.className = "yr-side-caption-item yr-future";
        row.dataset.startMs = String(item.startMs);
        row.tabIndex = 0;
        row.setAttribute("role", "button");
        row.setAttribute("aria-label", `${item.timestamp}: ${item.text}`);
        const time = document.createElement("span");
        time.className = "yr-side-caption-time";
        time.textContent = item.timestamp;
        const text = document.createElement("span");
        text.className = "yr-side-caption-text";
        if (item.tokens) {
          for (const token of item.tokens) {
            if (!token.vocabulary) {
              text.append(document.createTextNode(token.surface || ""));
              continue;
            }
            const word = document.createElement("button");
            word.type = "button";
            word.className = "yr-word yr-side-word";
            if (token.studying) word.classList.add("yr-studying");
            else if (cacheReady && !token.known) word.classList.add("yr-unknown");
            else if (cacheReady && token.known) word.classList.add("yr-known");
            if (showFurigana && /\p{Script=Han}/u.test(token.surface || "") && token.reading) {
              const ruby = document.createElement("ruby");
              const surface = document.createElement("span");
              const reading = document.createElement("rt");
              surface.textContent = token.surface;
              reading.textContent = token.reading;
              ruby.append(surface, reading);
              word.append(ruby);
            } else {
              word.textContent = token.surface || "";
            }
            word.title = `${token.base} · ${token.reading} · click for details`;
            word.setAttribute("aria-label", `${token.surface}, dictionary form ${token.base}, click for details`);
            word.addEventListener("click", (event) => {
              event.preventDefault();
              event.stopPropagation();
              onWordClick?.(token, item);
            });
            text.append(word);
          }
        } else {
          text.textContent = item.text;
        }
        row.append(time, text);
        row.addEventListener("click", () => onSeek(item.startMs));
        row.addEventListener("keydown", (event) => {
          if (event.target !== row || (event.key !== "Enter" && event.key !== " ")) return;
          event.preventDefault();
          onSeek(item.startMs);
        });
        this.sideCaptions.append(row);
      }
      if (!items?.length) {
        const empty = document.createElement("div");
        empty.className = "yr-side-caption-empty";
        empty.textContent = "Captions will appear here when a Japanese track is loaded.";
        this.sideCaptions.append(empty);
      }
    }

    setTimelineCurrent(startMs) {
      const normalized = Number.isFinite(startMs) ? startMs : null;
      if (normalized === this.currentTimelineStart) return;
      this.currentTimelineStart = normalized;
      let active = null;
      for (const button of this.sideCaptions.querySelectorAll(".yr-side-caption-item")) {
        const itemStart = Number(button.dataset.startMs);
        const state = normalized == null ? "future" : itemStart < normalized ? "past" : itemStart === normalized ? "current" : "future";
        button.classList.toggle("yr-past", state === "past");
        button.classList.toggle("yr-current", state === "current");
        button.classList.toggle("yr-future", state === "future");
        if (state === "current") {
          button.setAttribute("aria-current", "true");
          active = button;
        } else {
          button.removeAttribute("aria-current");
        }
      }
      if (active && this.viewMode === "side") active.scrollIntoView({ block: "center", behavior: "smooth" });
    }

    setSideAnchor(video) {
      if (video) this.lastVideo = video;
      if (this.viewMode !== "side" || this.readerMode) return;
      const rect = this.lastVideo?.getBoundingClientRect?.();
      const gap = 12;
      const preferredWidth = 360;
      let width = Math.min(preferredWidth, Math.max(280, innerWidth - 24));
      let left = innerWidth - width - gap;
      let top = 72;
      let height = Math.max(280, innerHeight - top - gap);
      if (rect && rect.width > 0 && rect.height > 0) {
        const rightSpace = innerWidth - rect.right - gap;
        const leftSpace = rect.left - gap;
        if (rightSpace >= 280) {
          width = Math.min(preferredWidth, rightSpace);
          left = rect.right + gap;
        } else if (leftSpace >= 280) {
          width = Math.min(preferredWidth, leftSpace);
          left = rect.left - width - gap;
        }
        top = Math.max(8, rect.top);
        height = Math.min(Math.max(280, rect.height), innerHeight - top - 8);
      }
      this.host.classList.add("yr-positioned");
      this.host.style.left = `${Math.round(Math.max(8, left))}px`;
      this.host.style.top = `${Math.round(top)}px`;
      this.host.style.bottom = "auto";
      this.host.style.width = `${Math.round(width)}px`;
      this.host.style.height = `${Math.round(height)}px`;
      this.host.style.transform = "none";
    }

    setPosition(position) {
      this.position = position && Number.isFinite(position.x) && Number.isFinite(position.y)
        ? { x: Math.min(1, Math.max(0, position.x)), y: Math.min(1, Math.max(0, position.y)) }
        : null;
      if (this.viewMode === "side") {
        this.setSideAnchor(this.lastVideo);
        return;
      }
      if (!this.position) {
        this.host.classList.remove("yr-positioned");
        this.host.style.removeProperty("left");
        this.host.style.removeProperty("top");
        this.host.style.removeProperty("bottom");
        this.host.style.removeProperty("transform");
        return;
      }
      requestAnimationFrame(() => {
        if (!this.position || !this.host.isConnected) return;
        const rect = this.host.getBoundingClientRect();
        const maxLeft = Math.max(0, innerWidth - rect.width);
        const maxTop = Math.max(0, innerHeight - rect.height);
        this.placeAt(this.position.x * maxLeft, this.position.y * maxTop);
      });
    }

    startDrag(event) {
      if (this.viewMode === "side" || event.button !== 0 || event.target.closest("button, select, input, a")) return;
      const rect = this.host.getBoundingClientRect();
      this.dragState = { pointerId: event.pointerId, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top };
      this.toolbar.setPointerCapture(event.pointerId);
      this.host.classList.add("yr-dragging");
      event.preventDefault();
    }

    moveDrag(event) {
      if (!this.dragState || event.pointerId !== this.dragState.pointerId) return;
      const rect = this.host.getBoundingClientRect();
      const left = Math.min(Math.max(0, event.clientX - this.dragState.offsetX), Math.max(0, innerWidth - rect.width));
      const top = Math.min(Math.max(0, event.clientY - this.dragState.offsetY), Math.max(0, innerHeight - rect.height));
      this.placeAt(left, top);
    }

    endDrag(event) {
      if (!this.dragState || event.pointerId !== this.dragState.pointerId) return;
      if (this.toolbar.hasPointerCapture(event.pointerId)) this.toolbar.releasePointerCapture(event.pointerId);
      this.dragState = null;
      this.host.classList.remove("yr-dragging");
      const rect = this.host.getBoundingClientRect();
      const position = {
        x: rect.left / Math.max(1, innerWidth - rect.width),
        y: rect.top / Math.max(1, innerHeight - rect.height)
      };
      this.position = position;
      this.onPositionChange?.(position);
    }

    placeAt(left, top) {
      this.host.classList.add("yr-positioned");
      this.host.style.left = `${Math.round(left)}px`;
      this.host.style.top = `${Math.round(top)}px`;
      this.host.style.bottom = "auto";
      this.host.style.transform = "none";
    }

    queueKeepOnScreen() {
      if (this.viewMode === "side") return;
      if (!this.position) return;
      requestAnimationFrame(() => this.setPosition(this.position));
    }

    setKnownPercentage(stats, state = "ready") {
      if (state === "hidden") {
        this.knownPercent.hidden = true;
        return;
      }
      this.knownPercent.hidden = false;
      if (state === "loading") {
        this.knownPercent.textContent = "Known: …";
        this.knownPercent.title = "Calculating known-word coverage for this caption track";
        return;
      }
      const known = Number(stats?.known) || 0;
      const total = Number(stats?.total) || 0;
      const percent = Number(stats?.percent) || 0;
      this.knownPercent.textContent = `Known: ${percent}%`;
      this.knownPercent.title = total
        ? `${known.toLocaleString()} of ${total.toLocaleString()} vocabulary-word occurrences are known`
        : "No vocabulary words were found in this caption track";
    }

    showWordCard(token, context, state = {}) {
      this.wordCard.hidden = false;
      this.wordCard.replaceChildren();

      const close = document.createElement("button");
      close.type = "button";
      close.className = "yr-word-close";
      close.textContent = "×";
      close.addEventListener("click", () => { this.wordCard.hidden = true; });

      const heading = document.createElement("div");
      heading.className = "yr-word-heading";
      heading.textContent = `${token.surface}  →  ${token.base}`;

      const details = document.createElement("div");
      details.className = "yr-word-meta";
      details.textContent = `${token.reading || "No reading"} · ${token.partOfSpeech || "Unknown part of speech"} · ${context.timestamp}`;

      const sentence = document.createElement("div");
      sentence.className = "yr-word-sentence";
      sentence.textContent = context.caption;

      const conjugation = document.createElement("div");
      conjugation.className = "yr-word-conjugation";
      const breakdown = globalThis.YRTokenizer?.conjugationBreakdown?.(token);
      if (breakdown) {
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "yr-conjugation-toggle";
        toggle.textContent = "Conjugation breakdown";
        toggle.setAttribute("aria-expanded", "false");
        const panel = document.createElement("div");
        panel.className = "yr-conjugation-panel";
        panel.hidden = true;
        const summary = document.createElement("div");
        summary.className = "yr-conjugation-summary";
        summary.textContent = `${breakdown.expression} ← ${breakdown.dictionaryForm} · ${breakdown.summary}`;
        const list = document.createElement("ol");
        for (const step of breakdown.steps) {
          const item = document.createElement("li");
          item.textContent = step;
          list.append(item);
        }
        if (breakdown.type) {
          const type = document.createElement("div");
          type.className = "yr-conjugation-type";
          type.textContent = `Verb class: ${breakdown.type}`;
          panel.append(summary, list, type);
        } else {
          panel.append(summary, list);
        }
        toggle.addEventListener("click", () => {
          panel.hidden = !panel.hidden;
          toggle.setAttribute("aria-expanded", String(!panel.hidden));
          toggle.textContent = panel.hidden ? "Conjugation breakdown" : "Hide conjugation breakdown";
        });
        conjugation.append(toggle, panel);
      }

      const resultArea = document.createElement("div");
      resultArea.className = "yr-word-results";
      if (state.jishoUrl) {
        const jishoLink = document.createElement("a");
        jishoLink.className = "yr-jisho-link";
        jishoLink.href = state.jishoUrl;
        jishoLink.target = "_blank";
        jishoLink.rel = "noopener noreferrer";
        jishoLink.textContent = "Open full result in Jisho ↗";
        resultArea.append(jishoLink);
      }
      if (state.loading) resultArea.append(document.createTextNode("Looking up this dictionary form…"));
      else if (state.error) {
        resultArea.classList.add("yr-error");
        const error = document.createElement("div");
        error.textContent = state.error;
        resultArea.append(error);
        if (state.onRetry) {
          const retry = document.createElement("button");
          retry.type = "button";
          retry.className = "yr-retry-lookup";
          retry.textContent = "Retry lookup";
          retry.addEventListener("click", state.onRetry);
          resultArea.append(retry);
        }
      } else if (state.words) {
        if (!state.words.length) {
          const empty = document.createElement("div");
          empty.textContent = "No matching dictionary entry was found.";
          resultArea.append(empty);
        }
        for (const word of state.words) resultArea.append(this.createDictionaryResult(word, state));
      }

      this.wordCard.append(close, heading, details);
      if (breakdown) this.wordCard.append(conjugation);
      this.wordCard.append(sentence, resultArea);
    }

    createCardClose() {
      const close = document.createElement("button");
      close.type = "button";
      close.className = "yr-word-close";
      close.textContent = "×";
      close.addEventListener("click", () => { this.wordCard.hidden = true; });
      return close;
    }

    createDictionaryResult(word, state) {
      const row = document.createElement("div");
      row.className = "yr-dictionary-result";
      const title = document.createElement("div");
      title.className = "yr-result-title";
      title.textContent = `${word.written}${word.reading && word.reading !== word.written ? `【${word.reading}】` : ""}`;
      const meaning = document.createElement("div");
      meaning.textContent = word.meanings?.join("; ") || "No English definition returned.";
      row.append(title, meaning);
      const actions = state.actions || (state.onAdd ? [{ label: state.addLabel || "Add to selected Renshuu destination", onClick: state.onAdd }] : []);
      for (const action of actions) {
        const add = document.createElement("button");
        add.type = "button";
        add.className = "yr-add-word";
        add.textContent = action.label;
        add.addEventListener("click", () => action.onClick(word, add));
        row.append(add);
      }
      return row;
    }

    destroy() {
      this.host.remove();
    }
  }

  root.YRCaptionOverlay = CaptionOverlay;
})(globalThis);
