import type { Meta, StoryObj } from "@storybook/react-vite";
import { useTable } from "@tanstack/react-table";
import type { ColumnDef } from "@tanstack/react-table";

import { DataTableColumnHeader } from "./column-header";
import type { DataTableFeatures } from "./features";
import { dataTableFeatures } from "./features";

interface Row {
  name: string;
}

const rows: Row[] = [{ name: "Ada" }];

const columns: ColumnDef<DataTableFeatures, Row>[] = [
  {
    accessorKey: "name",
    enableSorting: true,
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title="Name" />
    ),
  },
];

interface HeaderHostProps {
  title: string;
  canHide?: boolean;
}

const createColumns = (
  title: string,
  canHide = true
): ColumnDef<DataTableFeatures, Row>[] => [
  {
    accessorKey: "name",
    enableHiding: canHide,
    enableSorting: true,
    header: ({ column }) => (
      <DataTableColumnHeader column={column} title={title} />
    ),
  },
];

const HeaderHost = ({ title, canHide = true }: HeaderHostProps) => {
  const table = useTable({
    columns: createColumns(title, canHide),
    data: rows,
    features: dataTableFeatures,
  });

  const column = table.getColumn("name");

  if (!column) {
    throw new Error("expected column");
  }

  return <DataTableColumnHeader column={column} title={title} />;
};

const staticColumns: ColumnDef<DataTableFeatures, Row>[] = columns.map(
  (column) => ({ ...column, enableSorting: false })
);

const NonSortableHost = () => {
  const table = useTable({
    columns: staticColumns,
    data: rows,
    features: dataTableFeatures,
  });

  const column = table.getColumn("name");

  if (!column) {
    throw new Error("expected column");
  }

  return <DataTableColumnHeader column={column} title="Name (static)" />;
};

const meta = {
  component: HeaderHost,
  parameters: {
    docs: {
      description: {
        component:
          "Sortable column header with a dropdown menu (Asc/Desc/Hide). Used via `columns.header` in `ColumnDef`.",
      },
    },
    layout: "padded",
  },
  tags: ["autodocs"],
  title: "Patterns/DataTable/Parts/ColumnHeader",
} satisfies Meta<typeof HeaderHost>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { title: "Name" },
};

export const NonHideable: Story = {
  args: { canHide: false, title: "Actions" },
};

export const NonSortable: Story = {
  args: { title: "Name (static)" },
  render: () => <NonSortableHost />,
};
