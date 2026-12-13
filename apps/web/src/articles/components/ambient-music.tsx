import { useRef, useState } from "react";
import { Music, Pause, Play, SkipForward } from "@my-knowledge/ui/icons";

import type { InterfaceMessages } from "@/i18n/registry";

const trackOrigin = "https://img.yiming1234.cn/minecraft/music/game/";

const tracks = [
  { file: "sweden", title: "Sweden" },
  { file: "wet_hands", title: "Wet Hands" },
  { file: "minecraft", title: "Minecraft" },
  { file: "subwoofer_lullaby", title: "Subwoofer Lullaby" },
  { file: "mice_on_venus", title: "Mice on Venus" },
  { file: "living_mice", title: "Living Mice" },
  { file: "clark", title: "Clark" },
  { file: "key", title: "Key" },
  { file: "oxygene", title: "Oxygène" },
  { file: "comforting_memories", title: "Comforting Memories" },
  { file: "floating_dream", title: "Floating Dream" },
  { file: "an_ordinary_day", title: "An Ordinary Day" },
  { file: "left_to_bloom", title: "Left to Bloom" },
  { file: "one_more_day", title: "One More Day" },
  { file: "echo_in_the_wind", title: "Echo in the Wind" },
  { file: "a_familiar_room", title: "A Familiar Room" },
  { file: "featherfall", title: "Featherfall" },
  { file: "komorebi", title: "Komorebi" },
  { file: "yakusoku", title: "Yakusoku" },
];

type Track = (typeof tracks)[number];

export function AmbientMusic({ messages }: { messages: InterfaceMessages["article"] }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [track, setTrack] = useState<Track | null>(null);
  const [playing, setPlaying] = useState(false);

  const start = (element: HTMLAudioElement) =>
    element.play().catch(() => setPlaying(!element.paused));

  const playRandom = () => {
    const element = audio.current;
    const choices = tracks.filter((entry) => entry !== track);
    const next = choices[Math.floor(Math.random() * choices.length)];
    if (!element || !next) return;
    setTrack(next);
    element.src = `${trackOrigin}${next.file}.ogg`;
    element.volume = 0.5;
    void start(element);
  };

  const toggle = () => {
    const element = audio.current;
    if (!element) return;
    if (track === null) playRandom();
    else if (playing) element.pause();
    else void start(element);
  };

  return (
    <div className="article-music" role="group" aria-label={messages.music}>
      <audio
        ref={audio}
        preload="none"
        onEnded={playRandom}
        onPause={() => setPlaying(false)}
        onPlay={() => setPlaying(true)}
      />
      <button
        type="button"
        className="article-music-button"
        aria-label={playing ? messages.pauseMusic : messages.playMusic}
        title={playing ? messages.pauseMusic : messages.playMusic}
        onClick={toggle}
      >
        {track === null ? (
          <Music aria-hidden="true" />
        ) : playing ? (
          <Pause aria-hidden="true" />
        ) : (
          <Play aria-hidden="true" />
        )}
      </button>
      {track === null ? null : (
        <>
          <span className="article-music-title" aria-live="polite">
            {track.title}
          </span>
          <button
            type="button"
            className="article-music-button"
            aria-label={messages.nextTrack}
            title={messages.nextTrack}
            onClick={playRandom}
          >
            <SkipForward aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
}
