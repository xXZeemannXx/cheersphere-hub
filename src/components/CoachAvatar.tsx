import { Coach } from "@/lib/types";

interface CoachAvatarProps {
  coach: Pick<
    Coach,
    "name" | "initials" | "accentGradient" | "photoUrl" | "photoPosition"
  >;
  size?: "sm" | "md" | "lg" | "xl";
  shape?: "circle" | "rounded";
  className?: string;
}

const SIZE_CLASSES = {
  sm: "w-10 h-10 text-xs",
  md: "w-11 h-11 text-sm",
  lg: "w-14 h-14 text-lg",
  xl: "w-20 h-20 sm:w-24 sm:h-24 text-2xl",
};

export function CoachAvatar({
  coach,
  size = "md",
  shape = "rounded",
  className = "",
}: CoachAvatarProps) {
  const shapeClass = shape === "circle" ? "rounded-full" : "rounded-2xl";
  const sizeClass = SIZE_CLASSES[size];

  if (coach.photoUrl) {
    return (
      <div
        className={`${sizeClass} ${shapeClass} overflow-hidden shrink-0 ring-2 ring-slate-100 shadow-sm bg-slate-200 ${className}`}
      >
        <img
          src={coach.photoUrl}
          alt={coach.name}
          className={`w-full h-full object-cover ${
            coach.photoPosition || "object-top"
          }`}
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} ${shapeClass} bg-gradient-to-br ${coach.accentGradient} text-white font-display font-extrabold flex items-center justify-center shrink-0 shadow-sm ${className}`}
    >
      {coach.initials}
    </div>
  );
}
