import React from "react";
import { Audio, Sequence, staticFile } from "remotion";

type Props = {
  /** Path relative to the project root (passed to staticFile()). */
  src: string;
  /** Frame within the current scene at which the effect fires. */
  startFrame?: number;
  volume?: number;
};

/** A one-shot sound effect, delayed to its trigger frame within the scene. */
export const SfxCue: React.FC<Props> = ({
  src,
  startFrame = 0,
  volume = 1,
}) => (
  <Sequence from={startFrame} layout="none">
    <Audio src={staticFile(src)} volume={volume} />
  </Sequence>
);
