    let lastSpokenKey = "";

    function ensureAudio() {
      const musicOn = document.getElementById("musicCheck")?.checked ?? (currentEp ? !!currentEp.music : true);
      if (!musicOn) {
        if (musicGain && audioCtx) musicGain.gain.setTargetAtTime(0.0, audioCtx.currentTime, 0.05);
        return;
      }
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audioCtx = new AC();
        musicGain = audioCtx.createGain();
        musicGain.gain.value = 0.085;
        musicGain.connect(audioCtx.destination);

        [130.81, 196.0, 261.63, 329.63].forEach((f, idx) => {
          const osc = audioCtx.createOscillator();
          const subGain = audioCtx.createGain();
          osc.type = idx === 0 ? "triangle" : "sine";
          osc.frequency.value = f;
          subGain.gain.value = idx === 0 ? 0.35 : 0.16;
          osc.connect(subGain);
          subGain.connect(musicGain);
          osc.start();
        });
      }
      if (musicGain && audioCtx) {
        musicGain.gain.setTargetAtTime(0.085, audioCtx.currentTime, 0.05);
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
    }

    function stopAudio() {
      if (musicGain && audioCtx) {
        musicGain.gain.setTargetAtTime(0.0, audioCtx.currentTime, 0.05);
      }
      if ("speechSynthesis" in window) {
        try { window.speechSynthesis.cancel(); } catch {}
      }
    }

    function speakCurrentScene(force = false) {
      if (!currentEp) return;
      if (!("speechSynthesis" in window)) return;
      const sc = currentEp.scenes[sceneIdx] || currentEp.scenes[0];
      const text = `${sc.heading}. ${sc.narration}`;
      const key = `${currentEp.id}:${sceneIdx}:${currentEp.lang || "id"}`;
      if (!force && key === lastSpokenKey) return;
      lastSpokenKey = key;

      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = currentEp.lang === "en" ? "en-US" : "id-ID";
        utter.rate = 0.98;
        utter.pitch = 1.0;
        utter.volume = 1.0;

        const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
        if (voices && voices.length) {
          const prefix = currentEp.lang === "en" ? "en" : "id";
          const matched = voices.find(v => (v.lang || "").toLowerCase().startsWith(prefix));
          if (matched) utter.voice = matched;
        }
        window.speechSynthesis.speak(utter);
      } catch (err) {
        console.warn("TTS error:", err);
      }
    }

    function togglePlay() {
      isPlaying = !isPlaying;
      document.getElementById("playBtn").textContent = isPlaying ? "Jeda" : "Putar";
      if (isPlaying) {
        ensureAudio();
        speakCurrentScene(true);
        lastTs = performance.now();
        requestAnimationFrame(loop);
      } else {
        stopAudio();
      }
    }

    function loop(ts) {
      if (!isPlaying) return;
      const dt = Math.min(0.1, (ts - lastTs) / 1000);
      lastTs = ts;
      sceneProgress += dt / SCENE_DUR;
      if (sceneProgress >= 1) {
        sceneProgress = 0;
        if (sceneIdx < 8) {
          sceneIdx += 1;
          renderScenePills();
          speakCurrentScene(true);
        } else {
          sceneIdx = 0;
          isPlaying = false;
          stopAudio();
          document.getElementById("playBtn").textContent = "Putar";
          renderScenePills();
          updateScriptAndMeta();
          drawFrame();
          return;
        }
      }
      updateScriptAndMeta();
      drawFrame();
      requestAnimationFrame(loop);
    }
