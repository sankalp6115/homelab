import React, { useState, useEffect, useRef } from 'react';
import { useSettingsStore } from '../../stores/useSettingsStore';

const EasterEggs = () => {
  const setIsOnekoEnabled = useSettingsStore((s) => s.setIsOnekoEnabled);
  const [cheatMode, setCheatMode] = useState(false);
  const sequenceRef = useRef([]);
  const konami = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"];
  const rainAudio = useRef(null);

  useEffect(() => {
    let input = "";
    const handleKeydown = (e) => {
      // Konami detection
      sequenceRef.current = [...sequenceRef.current, e.key].slice(-10);
      if (JSON.stringify(sequenceRef.current) === JSON.stringify(konami)) {
        setCheatMode(curr => !curr);
        sequenceRef.current = [];
      }

      // Neko detection
      input += e.key;
      if (input.endsWith("neko")) {
        setIsOnekoEnabled(prev => !prev);
        input = "";
      }
      if (input.length > 10) input = input.slice(-10);
    };

    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, [setIsOnekoEnabled]);

  useEffect(() => {
    if (!cheatMode) return;

    if (!rainAudio.current) {
      const audio = new Audio("/assets/sounds/rain.wav");
      audio.loop = true;
      audio.volume = 0.2;
      rainAudio.current = audio;
    }

    const audio = rainAudio.current;
    audio.play().catch(error => {
      if (error.name !== "AbortError") console.log("Rain sound blocked:", error);
    });

    return () => {
      audio.pause();
      audio.currentTime = 0;
    };
  }, [cheatMode]);

  return (
    <>
      {cheatMode && (
        <div className="cheat-code">
          <div className="cheat-code-content">
          </div>
          {/* Visual rain filter */}
          <div className="cheat-code-rain"></div>
        </div>
      )}
    </>
  );
};

export default EasterEggs;
