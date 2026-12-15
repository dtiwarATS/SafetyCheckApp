import React, { useState } from "react";
import {
  Table,
  TableHeader,
  TableRow,
  TableHeaderCell,
  TableBody,
  TableCell,
  Button,
  Dropdown,
  Option,
  makeStyles,
  Tooltip,
  FluentProvider,
  Dialog,
  DialogSurface,
  DialogBody,
  DialogTitle,
  DialogContent,
  DialogActions,
  DialogTrigger,
  useRestoreFocusTarget,
} from "@fluentui/react-components";
import { Add20Regular, Edit20Regular, Delete20Regular, Save20Regular } from "@fluentui/react-icons";
import { useTeamsFluentTheme } from "../theme/teamsFluentTheme";
import RecipientSelector from "./RecipientSelector";

const useStyles = makeStyles({
  addButton: { marginBottom: "1rem" },
  actionButton: { marginRight: "0.5rem" },
  table: { minWidth: "500px" },
});

export interface MappingRow {
  id: number;
  location: string[];
  emergencyContacts: string[];
  isEditing: boolean;
}

const Office365MappingTable: React.FC<any> = () => {
  const userTheme = useTeamsFluentTheme();
  const classes = useStyles();
  const [rows, setRows] = useState<MappingRow[]>([]);
  const [editCache, setEditCache] = useState<Record<number, MappingRow>>({});
  const [nextId, setNextId] = useState(1);
  const [open, setOpen] = useState(false);
  const restoreFocusTargetAttribute = useRestoreFocusTarget();

  const handleAddRow = () => {
    setRows([
      ...rows,
      {
        id: nextId,
        location: [],
        emergencyContacts: [],
        isEditing: true,
      },
    ]);
    setNextId(nextId + 1);
  };

  const handleEdit = (id: number) => {
    const row = rows.find((r) => r.id === id);
    if (row) {
      setEditCache({ ...editCache, [id]: { ...row } });
      setRows(
        rows.map((r) =>
          r.id === id ? { ...r, isEditing: true } : r
        )
      );
    }
  };

  const handleDelete = (id: number) => {
    setRows(rows.filter((r) => r.id !== id));
    const newCache = { ...editCache };
    delete newCache[id];
    setEditCache(newCache);
  };

  const handleSave = (id: number) => {
    setRows(
      rows.map((r) =>
        r.id === id ? { ...r, isEditing: false } : r
      )
    );
    const newCache = { ...editCache };
    delete newCache[id];
    setEditCache(newCache);
  };

  const handleChange = (
    id: number,
    field: "location" | "emergencyContacts",
    value: string[]
  ) => {
    setRows(
      rows.map((r) =>
        r.id === id ? { ...r, [field]: value } : r
      )
    );
  };

  return (
    <FluentProvider
      theme={userTheme}
    >
      <Dialog open={open} onOpenChange={(_, data) => setOpen(!!data.open)}>
        <DialogTrigger disableButtonEnhancement>
          <Button appearance="primary" onClick={() => setOpen(true)} {...restoreFocusTargetAttribute}>
            Setup location-based emergency contacts
          </Button>
        </DialogTrigger>
        <DialogSurface style={{ maxWidth: "70vw", minWidth: "545px", minHeight: "400px", height: "500px" }}>
          <DialogBody style={{ height: "100%" }}>
            <DialogTitle>Location-based Emergency Contacts</DialogTitle>
            <DialogContent>
              <RecipientSelector
                fromSettings={true}
                users={[
                  { userAadObjId: "1", value: "1", title: "Alice", country: "USA", city: "New York", department: "HR" },
                  { userAadObjId: "2", value: "2", title: "Bob", country: "UK", city: "London", department: "IT" },
                  { userAadObjId: "3", value: "3", title: "Charlie", country: "Germany", city: "Berlin", department: "Finance" },
                  { userAadObjId: "4", value: "4", title: "Diana", country: "Japan", city: "Tokyo", department: "Admin" },
                ]}
                countries={["USA", "UK", "Germany", "Japan"]}
                cities={[
                  { city: "New York", country: "USA" },
                  { city: "London", country: "UK" },
                  { city: "Berlin", country: "Germany" },
                  { city: "Tokyo", country: "Japan" },
                ]}
                departments={[
                  { department: "HR", city: "New York", country: "USA" },
                  { department: "IT", city: "London", country: "UK" },
                  { department: "Finance", city: "Berlin", country: "Germany" },
                  { department: "Admin", city: "Tokyo", country: "Japan" },
                ]}
                selectedUsers={[]}
                open={true}
                onClose={() => { }}
                onSave={() => { }}
                currentTeamInfo={{ FILTER_ENABLED: true }}
              />
            </DialogContent>
            <DialogActions>
              <Button appearance="secondary" onClick={() => setOpen(false)}>
                Close
              </Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </FluentProvider>
  );
};

export default Office365MappingTable; 