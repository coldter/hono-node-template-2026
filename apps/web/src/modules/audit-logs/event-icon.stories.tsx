import { AUDIT_EVENT_KEYS } from "@repo/shared/audit";
import type { Meta, StoryObj } from "@storybook/react-vite";

import { cn } from "@/lib/utils";

import { EventIcon } from "./event-icon";
import { getEventBadgeStyle, getEventDisplayName } from "./event-utils";

const meta = {
  args: { className: "size-4" },
  argTypes: {
    event: {
      control: "select",
      options: AUDIT_EVENT_KEYS,
    },
  },
  component: EventIcon,
  parameters: {
    docs: {
      description: {
        component:
          "Resolves an audit-log event name to the matching Lucide icon via `getEventIconName`. Falls back to `Activity` when the event is unknown.",
      },
    },
    layout: "centered",
  },
  tags: ["autodocs"],
  title: "Features/AuditLogs/EventIcon",
} satisfies Meta<typeof EventIcon>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { event: "user.created" } };

export const UnknownEvent: Story = { args: { event: "some.unknown.event" } };

export const AllVariants: Story = {
  args: { event: "user.created" },
  render: () => (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {AUDIT_EVENT_KEYS.map((event) => {
        const style = getEventBadgeStyle(event);

        return (
          <div
            className="flex items-center gap-2 rounded-md border p-2"
            key={event}
          >
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-lg",
                style.className
              )}
            >
              <EventIcon className="size-3.5" event={event} />
            </span>
            <span className="text-xs">{getEventDisplayName(event)}</span>
          </div>
        );
      })}
    </div>
  ),
};
