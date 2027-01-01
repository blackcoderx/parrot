"use client";

import { Input } from "@base-ui/react/input";
import styles from "./TextInput.module.css";

type Props = Omit<Input.Props, "className"> & {
  className?: string;
  ref?: React.Ref<HTMLInputElement>;
};

/** The app's one-line text box, on Base UI's Input. */
export function TextInput({ className, ...props }: Props) {
  return <Input className={`${styles.input} ${className ?? ""}`} {...props} />;
}
