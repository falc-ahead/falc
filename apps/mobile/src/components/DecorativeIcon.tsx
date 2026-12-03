import type { ComponentProps, JSX } from "react";
import { Ionicons } from "@expo/vector-icons";

type IoniconName = ComponentProps<typeof Ionicons>["name"];

export interface DecorativeIconProps {
  name: IoniconName;
  size: number;
  color: string;
}

/**
 * Every icon in the editorial layout is decoration: the surrounding label
 * carries the meaning. Hiding it from assistive tech keeps announcements short.
 */
export function DecorativeIcon({
  name,
  size,
  color,
}: DecorativeIconProps): JSX.Element {
  return (
    <Ionicons
      name={name}
      size={size}
      color={color}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
