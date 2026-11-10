import React from "react";
import { AbsoluteFill } from "remotion";
import { Character, type CharacterPosition } from "./Character";

export type DialogueCharacter = {
  name: string;
  position: CharacterPosition;
  poseSrc: string;
  expressionSrc?: string;
  mouthSrc?: string;
};

type Props = {
  characters: DialogueCharacter[];
  activeSpeaker?: string;
  shot?: "two-shot" | "reverse-shot" | "reaction";
};

/** Positions characters, cuts/pans emphasis to the active speaker, and dims listeners for reaction beats. */
export const DialogueStage: React.FC<Props> = ({
  characters,
  activeSpeaker,
  shot = "two-shot",
}) => {
  const emphasizeActive = shot !== "two-shot";

  return (
    <AbsoluteFill>
      {characters.map((character) => {
        const isActive = character.name === activeSpeaker;
        const opacity =
          emphasizeActive && activeSpeaker ? (isActive ? 1 : 0.5) : 1;
        const scale = emphasizeActive && isActive ? 1.08 : 1;
        return (
          <div
            key={character.name}
            style={{
              position: "absolute",
              inset: 0,
              opacity,
              transform: `scale(${scale})`,
            }}
          >
            <Character
              poseSrc={character.poseSrc}
              expressionSrc={character.expressionSrc}
              mouthSrc={isActive ? character.mouthSrc : undefined}
              position={character.position}
            />
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
