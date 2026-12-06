import { useState } from "react";

export function useFieldFeedback<Field extends string>() {
  const [edited, setEdited] = useState<Partial<Record<Field, boolean>>>({});
  const [validated, setValidated] = useState<Partial<Record<Field, boolean>>>(
    {},
  );

  return {
    edit(field: Field) {
      setEdited((current) =>
        current[field] ? current : { ...current, [field]: true },
      );
    },
    blur(field: Field) {
      if (edited[field]) {
        setValidated((current) =>
          current[field] ? current : { ...current, [field]: true },
        );
      }
    },
    message(field: Field, error: string) {
      return validated[field] ? error : "";
    },
  };
}
