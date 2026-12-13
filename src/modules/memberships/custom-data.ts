import { AppError } from "../../shared/errors/app-error.js";

interface FieldDefinition {
  fieldKey: string;
  label: string;
  dataType: string;
  isRequired: boolean;
  options: unknown;
  isActive: boolean;
}

function isDateString(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00.000Z`))
  );
}

function isEmpty(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim() === "")
  );
}

function checkValue(definition: FieldDefinition, value: unknown): void {
  const fail = (expected: string) => {
    throw new AppError(
      400,
      "INVALID_CUSTOM_FIELD_VALUE",
      `"${definition.label}" must be ${expected}.`,
    );
  };

  switch (definition.dataType) {
    case "text":
      if (typeof value !== "string") {
        fail("text");
      }
      break;

    case "number":
      if (typeof value !== "number" || !Number.isFinite(value)) {
        fail("a number");
      }
      break;

    case "date":
      if (!isDateString(value)) {
        fail("a date in YYYY-MM-DD format");
      }
      break;

    case "boolean":
      if (typeof value !== "boolean") {
        fail("true or false");
      }
      break;

    case "select": {
      const options = Array.isArray(definition.options)
        ? definition.options
        : [];

      if (typeof value !== "string" || !options.includes(value)) {
        fail(`one of: ${options.join(", ")}`);
      }
      break;
    }

    default:
      fail("a valid value");
  }
}

/**
 * Validates a membership's custom data against the field definitions for its
 * organization and membership type. Unknown keys are rejected so typos do not
 * silently disappear. Returns only the known fields.
 */
export function validateCustomData(
  definitions: FieldDefinition[],
  input: Record<string, unknown>,
): Record<string, unknown> {
  const active = definitions.filter((definition) => definition.isActive);
  const byKey = new Map(active.map((definition) => [definition.fieldKey, definition]));

  for (const key of Object.keys(input)) {
    if (!byKey.has(key)) {
      throw new AppError(
        400,
        "UNKNOWN_CUSTOM_FIELD",
        `There is no active custom field named "${key}".`,
      );
    }
  }

  const result: Record<string, unknown> = {};

  for (const definition of active) {
    const value = input[definition.fieldKey];

    if (isEmpty(value)) {
      if (definition.isRequired) {
        throw new AppError(
          400,
          "CUSTOM_FIELD_REQUIRED",
          `"${definition.label}" is required.`,
        );
      }

      continue;
    }

    checkValue(definition, value);
    result[definition.fieldKey] = value;
  }

  return result;
}
