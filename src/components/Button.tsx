import type { ComponentPropsWithoutRef } from "react";
import { Link, type LinkProps } from "react-router";
import styles from "./Button.module.scss";

type Appearance = {
  variant?: "primary" | "secondary";
  className?: string;
};

type ButtonProps = ComponentPropsWithoutRef<"button"> & Appearance;

export default function Button({
  variant = "secondary",
  type = "button",
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      data-button-variant={variant}
      className={className ? `${styles.button} ${className}` : styles.button}
    />
  );
}

export function ButtonLink({
  variant = "secondary",
  className,
  ...props
}: LinkProps & Appearance) {
  return (
    <Link
      {...props}
      data-button-variant={variant}
      className={className ? `${styles.button} ${className}` : styles.button}
    />
  );
}
