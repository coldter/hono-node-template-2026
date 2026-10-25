import type { Meta, StoryObj } from "@storybook/react-vite";
import { addDays } from "date-fns";
import { useState } from "react";
import type { DateRange } from "react-day-picker";

import { Calendar } from "./calendar";

const TODAY = new Date();
const IN_A_WEEK = addDays(TODAY, 6);

const DefaultCalendar = () => {
  const [date, setDate] = useState<Date | undefined>(TODAY);

  return (
    <Calendar
      className="rounded-md border"
      mode="single"
      onSelect={setDate}
      selected={date}
    />
  );
};

const RangeCalendar = () => {
  const [range, setRange] = useState<DateRange | undefined>({
    from: TODAY,
    to: IN_A_WEEK,
  });

  return (
    <Calendar
      className="rounded-md border"
      mode="range"
      numberOfMonths={2}
      onSelect={setRange}
      selected={range}
    />
  );
};

const DisabledDatesCalendar = () => {
  const [date, setDate] = useState<Date | undefined>();

  return (
    <Calendar
      className="rounded-md border"
      disabled={{ dayOfWeek: [0, 6] }}
      mode="single"
      onSelect={setDate}
      selected={date}
    />
  );
};

const meta = {
  component: Calendar,
  parameters: {
    docs: {
      description: {
        component:
          "Wraps react-day-picker with shadcn styles. Supports single-date, multi-date, and range selection, plus disabled dates via the `disabled` prop.",
      },
    },
    layout: "centered",
  },
  tags: ["autodocs"],
  title: "UI/Calendar",
} satisfies Meta<typeof Calendar>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => <DefaultCalendar />,
};

export const Range: Story = {
  render: () => <RangeCalendar />,
};

export const WithDisabledDates: Story = {
  render: () => <DisabledDatesCalendar />,
};
