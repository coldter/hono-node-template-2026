import { Eye, EyeOff } from "lucide-react";
import * as React from "react";

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/modules/ui/input-group";

type PasswordInputProps = Omit<
  React.ComponentProps<typeof InputGroupInput>,
  "type"
> & {
  ref?: React.Ref<HTMLInputElement>;
};

export const PasswordInput = ({
  className,
  disabled,
  ref,
  ...props
}: PasswordInputProps) => {
  const [showPassword, setShowPassword] = React.useState(false);

  return (
    <InputGroup className={className}>
      <InputGroupInput
        disabled={disabled}
        ref={ref}
        type={showPassword ? "text" : "password"}
        {...props}
      />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          aria-label={showPassword ? "Hide password" : "Show password"}
          disabled={disabled}
          onClick={() => setShowPassword((prev) => !prev)}
          size="icon-xs"
          type="button"
        >
          {showPassword ? <Eye size={16} /> : <EyeOff size={16} />}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
};
