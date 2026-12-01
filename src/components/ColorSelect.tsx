import { useId } from "react";
import * as Select from "@radix-ui/react-select";
import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from "@radix-ui/react-icons";
import type { ColorOption } from "../lib/colors";
import { ALL_COLORS } from "../lib/colors";

type Props = {
  id?: string;
  value?: string;
  onChange: (value: string) => void;
  label?: string;
  options?: ColorOption[];
  disabled?: boolean;
};

export default function ColorSelect({ id, value, onChange, label = "Färg", options, disabled }: Props) {
  const generatedId = useId();
  const selectId = id || generatedId;
  // An empty inventory is different from an omitted inventory.
  const colors = options ?? ALL_COLORS;
  const current = colors.find((color) => color.value === value);

  return (
    <div className="min-w-0">
      <label htmlFor={selectId} className="mb-1 block text-xs font-medium text-slate-600">{label}</label>
      <Select.Root value={current?.value ?? ""} onValueChange={onChange} disabled={disabled || !colors.length} required>
        <Select.Trigger id={selectId} className="flex h-9 w-full items-center gap-2 rounded-lg border border-gray-300 bg-white px-2.5 py-0 text-left text-sm disabled:bg-gray-50 disabled:text-gray-500">
          {current && <Swatch hex={current.hex} />}
          <span className="min-w-0 flex-1 truncate"><Select.Value placeholder={colors.length ? "Välj färg" : "Inga färger tillgängliga"}>{current?.label}</Select.Value></span>
          <Select.Icon className="ml-auto shrink-0" asChild><ChevronDownIcon /></Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Content position="popper" align="start" sideOffset={4} collisionPadding={8}
            className="z-50 flex min-w-[max(11rem,var(--radix-select-trigger-width))] max-h-[min(20rem,var(--radix-select-content-available-height))] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
            <Select.ScrollUpButton className="flex justify-center text-slate-500"><ChevronUpIcon /></Select.ScrollUpButton>
            <Select.Viewport>
              {colors.map(color => <Select.Item key={color.value} value={color.value} textValue={color.label}
                className="flex cursor-pointer select-none items-center gap-2.5 rounded-md px-2.5 py-2 text-sm text-slate-800 outline-none data-[highlighted]:bg-emerald-50">
                <Swatch hex={color.hex} />
                <Select.ItemText>{color.label}</Select.ItemText>
                <Select.ItemIndicator className="ml-auto text-emerald-700"><CheckIcon /></Select.ItemIndicator>
              </Select.Item>)}
            </Select.Viewport>
            <Select.ScrollDownButton className="flex justify-center text-slate-500"><ChevronDownIcon /></Select.ScrollDownButton>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}

function Swatch({ hex }: { hex: string }) {
  return <span aria-hidden="true" className="inline-block h-4 w-4 shrink-0 rounded-full border border-black/20" style={{ backgroundColor: hex }} />;
}
