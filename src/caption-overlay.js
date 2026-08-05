(function (root) {
  class CaptionOverlay {
    constructor() {
      this.host = document.createElement("section");
      this.host.id = "yr-caption-host";
      this.host.innerHTML = `
        <div class="yr-toolbar">
          <span class="yr-title">Renshuu captions</span>
          <select class="yr-track" aria-label="Japanese caption track"></select>
          <button class="yr-collapse" type="button" aria-label="Collapse caption panel">−</button>
        </div>
        <div class="yr-caption" aria-live="polite"></div>
        <div class="yr-status"></div>
        <div class="yr-word-card" hidden></div>`;
      this.caption = this.host.querySelector(".yr-caption");
      this.status = this.host.querySelector(".yr-status");
      this.track = this.host.querySelector(".yr-track");
      this.wordCard = this.host.querySelector(".yr-word-card");
      this.host.querySelector(".yr-collapse").addEventListener("click", (event) => {
        const collapsed = this.host.classList.toggle("yr-collapsed");
        event.currentTarget.textContent = collapsed ? "+" : "−";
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

    setCaption(text) {
      if (this.caption.textContent !== text) this.caption.textContent = text;
    }

    setCaptionTokens(tokens, cacheReady, onClick) {
      this.caption.replaceChildren();
      for (const token of tokens) {
        if (!token.vocabulary) {
          this.caption.append(document.createTextNode(token.surface));
          continue;
        }
        const span = document.createElement("button");
        span.type = "button";
        span.className = "yr-word";
        if (cacheReady && !token.known) span.classList.add("yr-unknown");
        else if (cacheReady && token.known) span.classList.add("yr-known");
        span.textContent = token.surface;
        span.title = `${token.base} · ${token.reading} · click for details`;
        span.setAttribute("aria-label", `${token.surface}, dictionary form ${token.base}, click for details`);
        span.addEventListener("click", () => onClick(token));
        this.caption.append(span);
      }
    }

    setStatus(message, isError = false) {
      this.status.textContent = message;
      this.status.classList.toggle("yr-error", isError);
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
      if (token.conjugationDescription) {
        const expression = token.conjugatedExpression && token.conjugatedExpression !== token.surface
          ? `Detected expression: ${token.conjugatedExpression}. `
          : "";
        const derived = token.derivedForm && token.derivedForm !== token.base
          ? `Derived form: ${token.derivedForm}. `
          : "";
        const rawForm = token.conjugationForm ? ` (${token.conjugationForm})` : "";
        const type = token.conjugationType ? ` · ${token.conjugationType}` : "";
        conjugation.textContent = `${derived}${expression}Analysis: ${token.conjugationDescription}${rawForm}${type}`;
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
      } else if (state.words) {
        if (!state.words.length) {
          const empty = document.createElement("div");
          empty.textContent = "No matching dictionary entry was found.";
          resultArea.append(empty);
        }
        for (const word of state.words) resultArea.append(this.createDictionaryResult(word, state));
      }

      this.wordCard.append(close, heading, details);
      if (conjugation.textContent) this.wordCard.append(conjugation);
      this.wordCard.append(sentence, resultArea);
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
