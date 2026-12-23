import { Image } from "react-native";
import type { ExerciseType } from "@shellty/api-contracts";
import { radii } from "@shellty/ui";
import welcome from "../../assets/characters/maja-welcome.jpg";
import exercise from "../../assets/characters/maja-exercise.jpg";
import teacher from "../../assets/characters/maja-teacher.jpg";
import summary from "../../assets/characters/maja-summary.jpg";
import ink from "../../assets/characters/ink.jpg";
import raku from "../../assets/characters/raku.jpg";
import echo from "../../assets/characters/echo.jpg";

const portraits = { welcome, exercise, teacher, summary };
const pets = { Ink: ink, Raku: raku, Echo: echo };
type Pet = keyof typeof pets;

export const exercisePets: Partial<Record<ExerciseType, Pet>> = {
  typed_answer: "Ink",
  ordering: "Raku",
  listening: "Echo",
};

export function MajaPortrait({
  scene,
  width,
}: {
  scene: keyof typeof portraits;
  width: number;
}) {
  return (
    <Image
      source={portraits[scene]}
      style={{ width, height: Math.round(width * 1.5), borderRadius: radii.lg }}
      fadeDuration={0}
      accessible={false}
      aria-hidden
    />
  );
}

export function ExercisePet({ name, size = 72 }: { name: Pet; size?: number }) {
  return (
    <Image
      source={pets[name]}
      style={{ width: size, height: size, borderRadius: radii.lg }}
      fadeDuration={0}
      accessible={false}
      aria-hidden
    />
  );
}
