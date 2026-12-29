import React, { useContext, useEffect, useState } from "react";
import {
  tokens,
  Dialog,
  DialogSurface,
  DialogBody,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Dropdown,
  Option,
  Field,
  Checkbox,
  Text,
  Input,
  useRestoreFocusTarget,
  Table,
  TableHeader,
  TableRow,
  TableHeaderCell,
  TableBody,
  TableCell,
  Tooltip,
  makeStyles,
  DialogTrigger,
  FluentProvider,
  useToastController,
  Toast,
  ToastTitle,
  Toaster,
  useId,
  ToastPosition,
  SearchBox,
  Popover,
  PopoverTrigger,
  PopoverSurface,
  Link,
  Divider,
} from "@fluentui/react-components";
import { List, ListItem } from "@fluentui/react-components";
import {
  Add20Regular,
  Edit20Regular,
  Delete20Regular,
  Save20Regular,
  DataFunnel24Regular,
} from "@fluentui/react-icons";
import { MaxWidth } from "@fluentui/react-teams/lib/cjs/components/Form/FormContent";
import { Row } from "react-bootstrap";
import {
  deleteSOSResponder,
  saveSOSResponder,
  saveSafetyCheckFilter,
  getSavedSafetyCheckFilters,
  deleteSavedSafetyCheckFilter,
} from "../service/botService";
import AutoPlacedMultiSelect from "./AutoPlacedMultiSelect";
import { useAppContext } from "../context/AppContext";
import { useTranslation } from "../utils/translations";
import { useTeamsFluentTheme } from "../theme/teamsFluentTheme";
const useStyles = makeStyles({
  addButton: { marginBottom: "1rem" },
  actionButton: { marginRight: "0.5rem" },
  table: { minWidth: "700px" },
  /** Fixed height; DialogBody uses recipientDBSettingsFilter to fill and delegate scroll to DialogContent */
  recipientDialogSurfaceSettingsFilter: {
    minWidth: "75vw",
    height: "58vh",
    // "@media (max-height: 899px)": {
    //   minWidth: "45vw",
    //   height: "65vh",
    // },
    "@media (min-width: 1999px) and (min-height: 900px) and (max-height: 999px)": {
      minWidth: "44vw",
      height: "56vh",
    },
      "@media (min-width: 1610px) and (max-width: 1900px) and (max-height: 899px)": {
      minWidth: "46vw",
      height: "58vh",
    },
    "@media (min-width: 1400px) and (max-width: 1600px) and (max-height: 899px)": {
      minWidth: "54vw",
      height: "58vh",
    },
    "@media (min-width: 1200px) and (max-width: 1300px) and (max-height: 899px)": {
      minWidth: "65vw",
      height: "58vh",
    },
  },
  /** Fills fixed-height DialogSurface; minHeight 0 lets DialogContent scroll inside */
  recipientDBSettingsFilter: {
    boxSizing: "border-box",
    display: "flex",
    flexDirection: "column",
    minHeight: 0,
    height: "100%",
    maxHeight: "100%",
    overflow: "hidden",
  },
});

const SavedFilterItemRenderer = ({
  option,
  checked,
  onClick,
  disabled,
}: {
  option: { label: string; value: string };
  checked: boolean;
  onClick: (
    e: React.ChangeEvent<HTMLInputElement> | React.MouseEvent<HTMLInputElement>,
  ) => void;
  disabled?: boolean;
}) => (
  <div className={`item-renderer ${disabled ? "disabled" : ""}`}>
    <input
      type="checkbox"
      onChange={onClick}
      checked={checked}
      tabIndex={-1}
      disabled={disabled}
    />
    <Tooltip content={option.label} relationship="label">
      <span
        style={{
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
          minWidth: 0,
          flex: 1,
        }}
      >
        {option.label}
      </span>
    </Tooltip>
  </div>
);

type EmergencyContactsSortColumn = "country" | "city" | "contacts";
type EmergencyContactsSortDirection = "asc" | "desc";

/** Sentinel stored in filter state; displayed via `noLocationSet` translation */
export const NO_LOCATION_SET_VALUE = "__NO_LOCATION_SET__";

function normalizeLocationStr(val: unknown): string {
  return String(val ?? "").trim();
}

function parseUserLocation(user: any): { city: string; country: string } {
  const dyn = normalizeLocationStr(user?.DYNAMIC_LOCATION);
  if (dyn) {
    const parts = dyn.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      return { city: parts[0], country: parts[parts.length - 1] };
    }
    if (parts.length === 1) {
      return { city: parts[0], country: "" };
    }
  }
  return {
    city: normalizeLocationStr(
      user?.city ?? user?.CITY ?? user?.City,
    ),
    country: normalizeLocationStr(
      user?.country ?? user?.COUNTRY ?? user?.Country,
    ),
  };
}

function userHasNoLocation(user: any): boolean {
  const { city, country } = parseUserLocation(user);
  return !city && !country;
}

function formatLocationFilterLabel(
  value: string,
  t: (key: string) => string,
): string {
  if (value === NO_LOCATION_SET_VALUE) {
    return t("noLocationSet");
  }
  return value;
}

function matchesCountryFilter(user: any, selectedCountries: string[]): boolean {
  if (selectedCountries.length === 0) return true;

  const wantsNoLocation = selectedCountries.includes(NO_LOCATION_SET_VALUE);
  const countryFilters = selectedCountries.filter(
    (c) => c !== NO_LOCATION_SET_VALUE,
  );
  const { country } = parseUserLocation(user);
  const legacyCountry = normalizeLocationStr(user?.country);

  const matchesNoLocation = wantsNoLocation && userHasNoLocation(user);
  const matchesNamedCountry =
    countryFilters.length > 0 &&
    (countryFilters.includes(country) ||
      countryFilters.includes(legacyCountry));

  if (wantsNoLocation && countryFilters.length > 0) {
    return matchesNoLocation || matchesNamedCountry;
  }
  if (wantsNoLocation) return matchesNoLocation;
  return matchesNamedCountry;
}

function matchesCityFilter(user: any, selectedCities: string[]): boolean {
  if (selectedCities.length === 0) return true;

  const wantsNoLocation = selectedCities.includes(NO_LOCATION_SET_VALUE);
  const cityFilters = selectedCities.filter((c) => c !== NO_LOCATION_SET_VALUE);
  const { city } = parseUserLocation(user);
  const legacyCity = normalizeLocationStr(user?.city);

  const matchesNoLocation = wantsNoLocation && userHasNoLocation(user);
  const matchesNamedCity =
    cityFilters.length > 0 &&
    (cityFilters.includes(city) || cityFilters.includes(legacyCity));

  if (wantsNoLocation && cityFilters.length > 0) {
    return matchesNoLocation || matchesNamedCity;
  }
  if (wantsNoLocation) return matchesNoLocation;
  return matchesNamedCity;
}

function userMatchesLocationFilters(
  user: any,
  selectedCountries: string[],
  selectedCities: string[],
): boolean {
  return (
    matchesCountryFilter(user, selectedCountries) &&
    matchesCityFilter(user, selectedCities)
  );
}

export const RecipientSelectorPopup: React.FC<any> = ({
  currTeamInfo,
  openPopup,
  onSave,
  onClose,
  onFilterSaved,
  user,
  countries,
  cities,
  departments,
  selectedUsers,
  sosResponderData,
  fromSettings = false,
  locationSource = null,
  userid,
  allTenantUsers = [],
  dialogTitle,
  userAadObjId,
  teams = [],
}) => {
  const userTheme = useTeamsFluentTheme();
  //const { allTenantUsers } = useAppContext();
  const { t } = useTranslation();
  // Create users list based on context:
  // - From Settings: team users + all tenant users (for location filtering)
  // - From Incident Creation: ONLY team users (no tenant users)
  const users = React.useMemo(() => {
    let combined: any[];

    if (fromSettings) {
      // Settings: Include both team users and all tenant users
      combined = [...user, ...(allTenantUsers || [])];
      console.log(
        `📋 Settings mode: Including team (${user.length}) + tenant users (${(allTenantUsers || []).length})`,
      );
    } else {
      // Incident Creation: ONLY team users
      combined = [...user];
      console.log(
        `📋 Incident Creation mode: Including ONLY team users (${user.length})`,
      );
    }

    // Deduplicate based on userAadObjId (unique identifier)
    const uniqueUsers = combined.reduce((acc, currentUser) => {
      const exists = acc.find(
        (u) => u.userAadObjId === currentUser.userAadObjId,
      );
      if (!exists) {
        acc.push(currentUser);
      }
      return acc;
    }, [] as any[]);

    console.log(
      `📋 Total users before deduplication: ${combined.length}, after: ${uniqueUsers.length}`,
    );
    return uniqueUsers;
  }, [user, allTenantUsers, fromSettings]);
  const restoreFocusTargetAttribute = useRestoreFocusTarget();
  const [selectedCountries, setSelectedCountries] = useState<string[]>([]);
  const [selectedCities, setSelectedCities] = useState<string[]>([]);
  const [Firstclick, setFirstclick] = useState<boolean>(true);
  const [selectedDepartments, setSelectedDepartments] = useState<string[]>([]);
  // Team filter (incident creation): users carry teamIds = comma list of their installed teams
  const [selectedTeams, setSelectedTeams] = useState<string[]>([]);
  const userInSelectedTeams = (u: any) => {
    if (selectedTeams.length === 0) return true;
    const ids = String(u?.teamIds || "").split(",");
    return selectedTeams.some((id) => ids.includes(id));
  };
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [selectedItems, setSelectedItems] = React.useState<any>([]);
  const [filteredUsers, setFilteredUsers] = useState(users);
  const [userSearchQuery, setUserSearchQuery] = useState<string>("");
  //const [currTeamInfo, setcurrTeamInfo] = useState(currTeamInfo);
  const [selected, setSelected] = useState([]);
  // Table state for settings
  const classes = useStyles();
  const [tableRows, setTableRows] = useState<any[]>([]);
  const [editCache, setEditCache] = useState<Record<number, any>>({});
  const [nextId, setNextId] = useState(1);
  const [sortColumn, setSortColumn] =
    useState<EmergencyContactsSortColumn>("country");
  const [sortDirection, setSortDirection] =
    useState<EmergencyContactsSortDirection>("asc");
  const [emergencyContactsFilterOpen, setEmergencyContactsFilterOpen] =
    useState(false);
  const [emergencyContactsFilterCountries, setEmergencyContactsFilterCountries] =
    useState<string[]>([]);
  const [emergencyContactsFilterCities, setEmergencyContactsFilterCities] =
    useState<string[]>([]);
  const [emergencyContactsFilterOptionsSearch, setEmergencyContactsFilterOptionsSearch] =
    useState("");
  const [emergencyCountryFilterExpanded, setEmergencyCountryFilterExpanded] =
    useState(false);
  const [emergencyCityFilterExpanded, setEmergencyCityFilterExpanded] =
    useState(false);
  const toasterId = useId("toaster");
  const { dispatchToast, dismissToast } = useToastController(toasterId);
  const [position, setPosition] = React.useState<ToastPosition>("top");
  // Add at the top inside your component
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [rowToDelete, setRowToDelete] = useState<number | null>(null);
  const [alertDialogOpen, setAlertDialogOpen] = useState(false);
  const [alertDialogText, setAlertDialogText] = useState("");
  const hasInitializedFromSelectedUsers = React.useRef(false);
  // Set when the user changes a country/city/department/team filter: the selection then becomes
  // exactly the licensed users matching all current filters (incident creation only).
  const filterChangedRef = React.useRef(false);

  // Saved Filters (incident creation only)
  const [savedFilters, setSavedFilters] = useState<any[]>([]);
  const [selectedSavedFilterId, setSelectedSavedFilterId] = useState<
    number | null
  >(null);
  const [saveFilterDialogOpen, setSaveFilterDialogOpen] = useState(false);
  const [saveFilterName, setSaveFilterName] = useState("");
  const [saveFilterLoading, setSaveFilterLoading] = useState(false);
  const saveFilterTriggerRef = React.useRef<HTMLButtonElement | null>(null);
  const saveFilterNameInputRef = React.useRef<HTMLInputElement | null>(null);
  const saveFilterRestoreFocusRef = React.useRef<HTMLElement | null>(null);
  const recipientDialogBodyRef = React.useRef<HTMLDivElement | null>(null);
  const primaryFilterControlRef = React.useRef<HTMLDivElement | null>(null);
  const baselineFilterRef = React.useRef<{
    countries: string[];
    cities: string[];
    departments: string[];
    teams?: string[];
    selectedUserIds: string[];
  } | null>(null);
  const currentFilterRef = React.useRef<{
    countries: string[];
    cities: string[];
    departments: string[];
    teams?: string[];
    selectedUserIds: string[];
  }>({ countries: [], cities: [], departments: [], teams: [], selectedUserIds: [] });

  useEffect(() => {
    const sosResponder = sosResponderData
      ? sosResponderData.filter((row: any) => {
          return row.TEAM_ID === currTeamInfo.teamId;
        })
      : [];
    setTableRows(
      sosResponder.map((row: any, index: number) => {
        return {
          id: index + 1,
          country: row.COUNTRY,
          city: row.CITY,
          department: row.DEPARTMENT,
          users: JSON.parse(row.RESPONDER),
          isEditing: false,
        };
      }),
    );
    setNextId(sosResponder.length + 1);
  }, [sosResponderData, currTeamInfo]);
  React.useEffect(() => {
    // No default location filter: the picker starts with everyone (incident creation and Settings).
    // Filter users by country, city, and department
    // Note: Search filtering is handled by MultiSelect component's filterOptions prop
    // let filusers = users.filter(
    //   (u) =>
    //     (selectedCountries.length === 0 ||
    //       selectedCountries.includes(u.country)) &&
    //     (selectedCities.length === 0 || selectedCities.includes(u.city)) &&
    //     (selectedDepartments.length === 0 ||
    //       selectedDepartments.includes(u.department)),
    // );

    let filusers = users.filter(
      (u) =>
        userMatchesLocationFilters(u, selectedCountries, selectedCities) &&
        (selectedDepartments.length === 0 ||
          selectedDepartments.includes(u.department)) &&
        (fromSettings || userInSelectedTeams(u)),
    );
    setFilteredUsers(filusers);
    if (!fromSettings && filterChangedRef.current) {
      filterChangedRef.current = false;
      setSelectedItems(
        filusers.filter((u) => u.hasLicense !== false).map((u) => u.userAadObjId),
      );
    }
    if (!fromSettings) {
      // Initialize from selectedUsers only once when popup opens
      if (openPopup && !hasInitializedFromSelectedUsers.current) {
        hasInitializedFromSelectedUsers.current = true;
        if (selectedUsers && selectedUsers.length > 0) {
          // Initialize with previously selected users (filter to only include users with licenses and match current filters)
          const selectedUserIds = new Set(
            selectedUsers.map((id: any) => String(id)),
          );
          const validSelectedUsers = filusers
            .filter((u) => {
              const userId = String(u.userAadObjId ?? "");
              const userValue = String(u.value ?? "");
              return (
                (selectedUserIds.has(userId) || selectedUserIds.has(userValue)) &&
                u.hasLicense !== false
              );
            })
            .map((u) => u.userAadObjId);
          setSelectedItems(
            validSelectedUsers.length > 0 ? validSelectedUsers : [],
          );
        } else {
          // If no previous selection, default to all filtered users with licenses
          setSelectedItems(
            filusers
              .filter((u) => u.hasLicense !== false)
              .map((u) => u.userAadObjId),
          );
        }
      } else if (!openPopup) {
        // Reset the flag when popup closes
        hasInitializedFromSelectedUsers.current = false;
      }
    }
  }, [
    selectedCountries,
    selectedCities,
    selectedDepartments,
    selectedTeams,
    selectedUsers,
    user,
    openPopup,
  ]);

  // Keep selectedItems in sync with filteredUsers - remove IDs that are no longer in filteredUsers
  // This runs when filteredUsers changes (due to filter changes), not when selectedItems changes from user interaction
  React.useEffect(() => {
    if (!fromSettings && filteredUsers.length > 0) {
      // Only keep selectedItems that are still in filteredUsers and have licenses
      const validSelectedItems = selectedItems.filter((id) =>
        filteredUsers.some(
          (user) => user.userAadObjId === id && user.hasLicense !== false,
        ),
      );
      // Only update if there's a difference to avoid unnecessary updates
      if (
        validSelectedItems.length !== selectedItems.length ||
        !validSelectedItems.every((id) => selectedItems.includes(id)) ||
        !selectedItems.every((id) => validSelectedItems.includes(id))
      ) {
        setSelectedItems(validSelectedItems);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredUsers, fromSettings]);

  const getCurrentFilterState = () => ({
    countries: [...selectedCountries],
    cities: [...selectedCities],
    departments: [...selectedDepartments],
    teams: [...selectedTeams],
    selectedUserIds: Array.isArray(selectedItems)
      ? [...selectedItems].sort()
      : [],
  });

  currentFilterRef.current = getCurrentFilterState();

  // Fetch saved filters and set baseline when popup opens (incident creation only)
  React.useEffect(() => {
    if (
      !fromSettings &&
      openPopup &&
      currTeamInfo?.tenant_id &&
      currTeamInfo?.FILTER_ENABLED
    ) {
      getSavedSafetyCheckFilters(currTeamInfo.tenant_id).then((rows) => {
        setSavedFilters(rows || []);
      });
      const tid = setTimeout(() => {
        baselineFilterRef.current = { ...currentFilterRef.current };
      }, 100);
      return () => clearTimeout(tid);
    }
    if (!openPopup) {
      setSelectedSavedFilterId(null);
      baselineFilterRef.current = null;
    }
  }, [
    openPopup,
    currTeamInfo?.tenant_id,
    currTeamInfo?.FILTER_ENABLED,
    fromSettings,
  ]);

  const handleSelectSavedFilter = (
    selectedList: { label: string; value: string | number }[],
  ) => {
    // Single-select: keep only the most recently selected filter
    const singleSelection =
      selectedList.length > 1 ? selectedList.slice(-1) : selectedList;
    if (!singleSelection?.length) {
      setSelectedSavedFilterId(null);
      setSelectedCountries([]);
      setSelectedCities([]);
      setSelectedDepartments([]);
      setSelectedTeams([]);
      setSelectedItems([]);
      return;
    }
    const id = Number(singleSelection[0].value);
    const row = savedFilters.find((f: any) => (f.id ?? f.ID ?? f.Id) === id);
    if (!row) return;
    const fj =
      typeof (row.filterJson ?? row.FilterJson) === "string"
        ? JSON.parse(row.filterJson ?? row.FilterJson ?? "{}")
        : (row.filterJson ?? row.FilterJson ?? {});
    setSelectedCountries(fj.selectedCountries || []);
    setSelectedCities(fj.selectedCities || []);
    setSelectedDepartments(fj.selectedDepartments || []);
    setSelectedTeams(fj.selectedTeams || []);
    setSelectedItems(fj.selectedUserIds || []);
    setSelectedSavedFilterId(id);
    baselineFilterRef.current = {
      countries: fj.selectedCountries || [],
      cities: fj.selectedCities || [],
      departments: fj.selectedDepartments || [],
      teams: fj.selectedTeams || [],
      selectedUserIds: fj.selectedUserIds || [],
    };
  };

  const handleOpenSaveFilterDialog = () => {
    saveFilterRestoreFocusRef.current =
      (document.activeElement as HTMLElement | null) || saveFilterTriggerRef.current;
    setSaveFilterName("");
    setSaveFilterDialogOpen(true);
  };

  const closeSaveFilterDialog = () => {
    setSaveFilterDialogOpen(false);
    window.setTimeout(() => {
      if (!openPopup) return;
      const target =
        saveFilterRestoreFocusRef.current || saveFilterTriggerRef.current;
      saveFilterRestoreFocusRef.current = null;
      if (!target) return;
      if (!document.contains(target)) return;
      if (document.activeElement === target) return;
      try {
        target.focus({ preventScroll: true });
      } catch {
        target.focus();
      }
    }, 0);
  };

  useEffect(() => {
    if (!saveFilterDialogOpen) return;
    const t = window.setTimeout(() => {
      const input = saveFilterNameInputRef.current;
      if (!input) return;
      if (document.activeElement === input) return;
      try {
        input.focus({ preventScroll: true });
      } catch {
        input.focus();
      }
    }, 0);
    return () => {
      window.clearTimeout(t);
    };
  }, [saveFilterDialogOpen]);

  useEffect(() => {
    if (!openPopup) return;
    if (saveFilterDialogOpen || deleteDialogOpen || alertDialogOpen) return;

    const t = window.setTimeout(() => {
      // Focus the dialog itself, not the first filter (no highlighted Country box on open);
      // Tab still moves to the first filter.
      const target = recipientDialogBodyRef.current;

      if (!target) return;
      if (!document.contains(target)) return;
      if (document.activeElement === target) return;
      try {
        target.focus({ preventScroll: true });
      } catch {
        target.focus();
      }
    }, 0);

    return () => {
      window.clearTimeout(t);
    };
  }, [openPopup, saveFilterDialogOpen, deleteDialogOpen, alertDialogOpen]);

  const performSaveFilter = async (name: string) => {
    const trimmed = name?.trim();
    if (!trimmed) return;
    const tenantId = currTeamInfo?.tenant_id;
    if (!tenantId || !userid) return;
    setSaveFilterLoading(true);
    const filterJson = {
      selectedCountries,
      selectedCities,
      selectedDepartments,
      selectedTeams,
      selectedUserIds: selectedItems,
    };
    const filterJsonStr = JSON.stringify(filterJson);
    const result = await saveSafetyCheckFilter({
      id: selectedSavedFilterId ?? undefined,
      tenantId,
      filterName: trimmed,
      filterJson: filterJsonStr,
      createdByUserId: userid,
      updatedByUserId: userid,
      userAadObjId: userAadObjId||userid,
    });
    setSaveFilterLoading(false);
    if (result?.success) {
      closeSaveFilterDialog();

      const id = result.id ?? selectedSavedFilterId;
      const newFilter = {
        Id: id,
        FilterName: trimmed,
        FilterJson: filterJsonStr,
      };

      setSavedFilters((prev) => {
        if (selectedSavedFilterId != null) {
          return prev.map((f: any) =>
            (f.id ?? f.ID ?? f.Id) === selectedSavedFilterId
              ? { ...f, ...newFilter }
              : f,
          );
        }
        return [...prev, newFilter];
      });

      if (selectedSavedFilterId == null && id != null) {
        setSelectedSavedFilterId(id);
      }

      baselineFilterRef.current = getCurrentFilterState();
      onFilterSaved?.();
    }
  };

  const handleSaveFilterSubmit = async () => {
    await performSaveFilter(saveFilterName ?? "");
  };

  const handleSaveFilterClick = () => {
    if (selectedSavedFilterId != null) {
      const selectedFilter = savedFilters.find(
        (f: any) => (f.id ?? f.ID ?? f.Id) === selectedSavedFilterId,
      );
      const name =
        selectedFilter?.filterName ??
        selectedFilter?.FILTER_NAME ??
        selectedFilter?.FilterName ??
        "";
      if (name) performSaveFilter(name);
    } else {
      handleOpenSaveFilterDialog();
    }
  };

  const handleDeleteSavedFilter = async () => {
    if (selectedSavedFilterId == null) return;
    const id = selectedSavedFilterId;
    const result = await deleteSavedSafetyCheckFilter(id);
    if (result?.success) {
      setSavedFilters((prev) =>
        prev.filter((f: any) => (f.id ?? f.ID ?? f.Id) !== id),
      );
      setSelectedSavedFilterId(null);
      setSelectedCountries([]);
      setSelectedCities([]);
      setSelectedDepartments([]);
      setSelectedTeams([]);
      setSelectedItems([]);
      baselineFilterRef.current = null;
      dispatchToast(
        <Toast>
          <ToastTitle>{t("filterDeleted") || "Filter deleted"}</ToastTitle>
        </Toast>,
        { position, intent: "success" },
      );
    } else {
      dispatchToast(
        <Toast>
          <ToastTitle>
            {result?.error || t("errorDeletingFilter") || "Error deleting filter"}
          </ToastTitle>
        </Toast>,
        { position, intent: "error" },
      );
    }
  };

  const saveFilterDisabled =
    selectedCountries.length === 0 &&
    selectedCities.length === 0 &&
    selectedDepartments.length === 0 &&
    selectedTeams.length === 0 &&
    selectedItems.length === 0;

  const filteredCities = React.useMemo(() => {
    const realCountries = selectedCountries.filter(
      (c) => c !== NO_LOCATION_SET_VALUE,
    );
    if (selectedCountries.length === 0) return cities;
    if (realCountries.length === 0) return [];
    return cities.filter((city) => realCountries.includes(city.country));
  }, [selectedCountries, cities]);

  const filteredDepartments = fromSettings
    ? departments
    : selectedCities.length > 0
      ? departments.filter((dept) => selectedCities.includes(dept.city))
      : selectedCountries.length > 0
        ? departments.filter((dept) => selectedCountries.includes(dept.country))
        : departments;
  const displayDepartmentList = filteredDepartments
    ? Array.from(
        new Map(
          filteredDepartments.map((item) => [
            String(item?.department ?? "").toLowerCase(),
            item,
          ]),
        ).values(),
      )
    : [];

  const handleUserToggle = (id: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(id) ? prev.filter((uid) => uid !== id) : [...prev, id],
    );
  };

  const handleSave = () => {
    let selUsers = users.filter((u) => selectedItems.includes(u.userAadObjId));
    let ids = selUsers.map((u) => u.value);
    let titles = selUsers.map((u) => u.title).join(", ");
    onSave(titles, ids);
    if (typeof onClose === "function") {
      onClose();
    }
  };

  // Table handlers for settings
  const handleAddRow = async () => {
    let tblRows: any = [];
    let count = tableRows.length;
    const selectedUserIdsForAdd: string[] = fromSettings
      ? (userValue as any[]).map((u: any) => u.value)
      : selectedItems;

    // Add ALL selected users, regardless of location filters
    // The location filters are just for UI filtering, not for restricting who can be added
    if (selectedDepartments.length > 0) {
      tblRows = selectedDepartments
        .map((dept) => {
          if (dept !== "select_all") {
            // Include ALL selected users for this department row
            // Don't filter by department - user explicitly selected them
            count++;
            return {
              id: count,
              department: dept,
              users: selectedUserIdsForAdd,
            };
          }
          return null;
        })
        .filter(Boolean);
    } else if (selectedCities.length > 0) {
      tblRows = selectedCities
        .map((city) => {
          if (city !== "select_all") {
            // Include ALL selected users for this city row
            // Don't filter by city - user explicitly selected them
            count++;
            return { id: count, city: city, users: selectedUserIdsForAdd };
          }
          return null;
        })
        .filter(Boolean);
    }
    if (selectedCountries.length > 0) {
      if (tblRows.length > 0) {
        tblRows = tblRows.map((row) => {
          return {
            ...row,
            country: selectedCountries[0],
          };
        });
      } else {
        tblRows = selectedCountries.map((country) => {
          count++;
          return { id: count, country: country, users: selectedUserIdsForAdd };
        });
      }
    }

    let duplicate = "";
    if (selectedDepartments.length > 0) {
      const duplicateDept = tableRows.find(
        (row) => row.department && selectedDepartments.includes(row.department),
      );
      if (duplicateDept) {
        duplicate = duplicateDept.department + " department";
      }
    }

    // For cities
    else if (selectedCities.length > 0) {
      const duplicateCity = tableRows.find(
        (row) => row.city && selectedCities.includes(row.city),
      );
      if (duplicateCity) {
        duplicate = duplicateCity.city + " city";
      }
    }

    // For countries (if only country is selected)
    else if (selectedCountries.length > 0) {
      const duplicateCountry = tableRows.find(
        (row) => row.country && selectedCountries.includes(row.country),
      );
      if (duplicateCountry) {
        duplicate = duplicateCountry.country + " country";
      }
    }
    if (duplicate) {
      setAlertDialogText(`${t("mappingIsAlreadyPresentFor")} ${duplicate}.`);
      setAlertDialogOpen(true);
      setTimeout(() => setAlertDialogOpen(false), 3000);
    } else if (tblRows.length > 0) {
      await saveSOSResponder(currTeamInfo.teamId, tblRows);
      setTableRows([...tableRows, ...tblRows]);
      setNextId(nextId + 1);
    }
    setSelectedCities([]); // Reset country when department changes
    setSelectedCountries([]); // Reset country when department changes
    setSelectedItems([]);
    setSelectedDepartments([]);
    if (fromSettings) {
      setUserValue([] as any);
    }
  };
  const handleEdit = (id: number) => {
    const row = tableRows.find((r) => r.id === id);
    if (row) {
      // Store original row data including original users list
      // This ensures "extra users" remain visible even when unchecked
      setEditCache({ ...editCache, [id]: { ...row } });
      setTableRows(
        tableRows.map((r) => (r.id === id ? { ...r, isEditing: true } : r)),
      );
    }
  };
  const handleDelete = async (id: number) => {
    let rowToBeDeleted = tableRows.find((r) => r.id === id);
    setTableRows(tableRows.filter((r) => r.id !== id));
    await deleteSOSResponder(
      currTeamInfo.teamId,
      rowToBeDeleted.country,
      rowToBeDeleted.city,
      rowToBeDeleted.department,
    );
  };
  const handleSaveRow = async (id: number) => {
    setTableRows(
      tableRows.map((r) => (r.id === id ? { ...r, isEditing: false } : r)),
    );
    const newCache = { ...editCache };
    delete newCache[id];
    setEditCache(newCache);
    await saveSOSResponder(
      currTeamInfo.teamId,
      tableRows.filter((r) => r.id === id),
    );
  };
  const handleTableChange = (id: number, field: any, value: string[]) => {
    setTableRows(
      tableRows.map((r) => (r.id === id ? { ...r, [field]: value } : r)),
    );
  };
  // Helper function to check if a row is "All, All" (both country and city are "All")
  const isAllAllRow = (row: any): boolean => {
    const country = String(row.country || "").trim();
    const city = String(row.city || "").trim();
    return country.toLowerCase() === "all" && city.toLowerCase() === "all";
  };

  const uniqueEmergencyTableCountries = React.useMemo(() => {
    const set = new Set<string>();
    tableRows.forEach((row: any) => {
      const v = row?.country;
      if (v == null || String(v).trim() === "") return;
      const trimmed = String(v).trim();
      if (trimmed.toLowerCase() === "all") return;
      set.add(trimmed);
    });
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "base" }),
    );
  }, [tableRows]);

  const uniqueEmergencyTableCities = React.useMemo(() => {
    const set = new Set<string>();
    tableRows.forEach((row: any) => {
      const v = row?.city;
      if (v == null || String(v).trim() === "") return;
      const trimmed = String(v).trim();
      if (trimmed.toLowerCase() === "all") return;
      set.add(trimmed);
    });
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: "base" }),
    );
  }, [tableRows]);

  const ecFilterQ = emergencyContactsFilterOptionsSearch.trim().toLowerCase();
  const ecFilterMatches = (val: string) => {
    if (!ecFilterQ) return true;
    const display = formatLocationFilterLabel(val, t).toLowerCase();
    return display.includes(ecFilterQ) || val.toLowerCase().includes(ecFilterQ);
  };

  const filteredEmergencyTableCountries = React.useMemo(
    () => uniqueEmergencyTableCountries.filter(ecFilterMatches),
    [uniqueEmergencyTableCountries, emergencyContactsFilterOptionsSearch],
  );

  const filteredEmergencyTableCities = React.useMemo(
    () => uniqueEmergencyTableCities.filter(ecFilterMatches),
    [uniqueEmergencyTableCities, emergencyContactsFilterOptionsSearch],
  );

  const toggleEmergencyContactsFilter = React.useCallback(
    (dim: "country" | "city", value: string) => {
      if (dim === "country") {
        setEmergencyContactsFilterCountries((prev) =>
          prev.includes(value)
            ? prev.filter((v) => v !== value)
            : [...prev, value],
        );
      } else {
        setEmergencyContactsFilterCities((prev) =>
          prev.includes(value)
            ? prev.filter((v) => v !== value)
            : [...prev, value],
        );
      }
    },
    [],
  );

  const EMERGENCY_FILTER_INITIAL = 5;

  const emergencyContactsFilteredRows = React.useMemo(() => {
    const hasCountry = emergencyContactsFilterCountries.length > 0;
    const hasCity = emergencyContactsFilterCities.length > 0;
    if (!hasCountry && !hasCity) return tableRows;
    return tableRows.filter((row: any) => {
      const country = String(row.country ?? "").trim();
      const city = String(row.city ?? "").trim();
      if (hasCountry) {
        const countryMatch = emergencyContactsFilterCountries.some((f) => {
          if (f === NO_LOCATION_SET_VALUE) {
            return country === NO_LOCATION_SET_VALUE;
          }
          return f === country;
        });
        if (!countryMatch) return false;
      }
      if (hasCity) {
        const cityMatch = emergencyContactsFilterCities.some((f) => {
          if (f === NO_LOCATION_SET_VALUE) {
            return city === NO_LOCATION_SET_VALUE;
          }
          return f === city;
        });
        if (!cityMatch) return false;
      }
      return true;
    });
  }, [tableRows, emergencyContactsFilterCountries, emergencyContactsFilterCities]);

  const emergencyContactsFilterActive =
    emergencyContactsFilterCountries.length > 0 ||
    emergencyContactsFilterCities.length > 0;

  const getContactsSortValue = (row: any): string => {
    if (!Array.isArray(row?.users)) {
      return "";
    }
    return row.users
      .map((cid: string) => {
        return users.find((u) => u.userAadObjId === cid)?.title || "";
      })
      .filter((name: string) => !!name)
      .join(", ")
      .toLowerCase();
  };

  const getComparableValue = (
    row: any,
    column: EmergencyContactsSortColumn,
  ): string => {
    if (column === "contacts") {
      return getContactsSortValue(row);
    }
    return String(row[column] || "").trim().toLowerCase();
  };

  const compareSortValues = (a: string, b: string): number => {
    if (!a && !b) return 0;
    if (!a) return 1;
    if (!b) return -1;
    return a.localeCompare(b, undefined, { sensitivity: "base" });
  };

  const handleHeaderSort = (column: EmergencyContactsSortColumn) => {
    if (sortColumn === column) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortColumn(column);
    setSortDirection("asc");
  };

  const getSortIndicator = (
    column: EmergencyContactsSortColumn,
  ): "↑" | "↓" | null => {
    if (sortColumn !== column) return null;
    return sortDirection === "asc" ? "↑" : "↓";
  };

  const getAriaSort = (column: EmergencyContactsSortColumn) => {
    if (sortColumn !== column) return "none";
    return sortDirection === "asc" ? "ascending" : "descending";
  };

  // Sort table rows: keep "All, All" row first, then sort by selected column
  const sortedTableRows = React.useMemo(() => {
    return [...emergencyContactsFilteredRows].sort((a, b) => {
      const aIsAllAll = isAllAllRow(a);
      const bIsAllAll = isAllAllRow(b);

      if (aIsAllAll && !bIsAllAll) return -1;
      if (!aIsAllAll && bIsAllAll) return 1;

      const aValue = getComparableValue(a, sortColumn);
      const bValue = getComparableValue(b, sortColumn);
      const comparison = compareSortValues(aValue, bValue);
      return sortDirection === "asc" ? comparison : -comparison;
    });
  }, [
    emergencyContactsFilteredRows,
    sortColumn,
    sortDirection,
    users,
  ]);

  const getFilteredUsers = (row: any) => {
    // If NOT from Settings, return ALL users (no location filtering)
    if (!fromSettings) {
      return users;
    }

    // Special case: "All, All" rows should show ALL team users
    if (isAllAllRow(row)) {
      return users;
    }

    // If from Settings, apply location filtering
    let locationFilteredUsers: any[] = [];

    // Get users matching the row's location filter
    if (row.department) {
      locationFilteredUsers = users.filter(
        (user) => user.department === row.department,
      );
    } else if (row.city) {
      if (row.city === NO_LOCATION_SET_VALUE) {
        locationFilteredUsers = users.filter((user) => userHasNoLocation(user));
      } else {
        locationFilteredUsers = users.filter(
          (user) =>
            parseUserLocation(user).city === row.city ||
            user.city === row.city,
        );
      }
    } else if (row.country) {
      if (row.country === NO_LOCATION_SET_VALUE) {
        locationFilteredUsers = users.filter((user) => userHasNoLocation(user));
      } else {
        locationFilteredUsers = users.filter(
          (user) =>
            parseUserLocation(user).country === row.country ||
            user.country === row.country,
        );
      }
    }

    // When editing, use ORIGINAL users list from editCache
    // This keeps "extra users" visible even when unchecked
    const originalUsers = editCache[row.id]?.users || row.users;

    // Include users from original selection (even if they don't match location)
    // This ensures "extra users" remain visible until Save is clicked
    if (originalUsers && originalUsers.length > 0) {
      const selectedUsers = users.filter((user) =>
        originalUsers.includes(user.userAadObjId),
      );

      // Combine location-filtered users with originally-selected users
      // Remove duplicates
      const combinedUsers = [...locationFilteredUsers, ...selectedUsers];
      const uniqueUsers = combinedUsers.filter(
        (user, index, self) =>
          index === self.findIndex((u) => u.userAadObjId === user.userAadObjId),
      );

      return uniqueUsers;
    }

    return locationFilteredUsers;
  };
  const noLocationOption = React.useMemo(
    () => ({ label: t("noLocationSet"), value: NO_LOCATION_SET_VALUE }),
    [t],
  );

  const options = React.useMemo(
    () => [
      noLocationOption,
      ...countries.map((c: any) => ({ label: c, value: c })),
    ],
    [countries, noLocationOption],
  );

  const optionCitities = React.useMemo(
    () => [
      noLocationOption,
      ...filteredCities.map((c: any) => ({
        label: c.city,
        value: c.city,
      })),
    ],
    [filteredCities, noLocationOption],
  );

  const cityValue = selectedCities.map((c) => ({
    label: formatLocationFilterLabel(c, t),
    value: c,
  }));
  const handleChange = (newSelected: any[]) => {
    // Reset dependent selections
    if (fromSettings && selectedDepartments.length > 0) {
      setSelectedDepartments([]);
    }
    filterChangedRef.current = true;
    setSelectedItems([]);

    const isSelectAll = newSelected.some((s) => s.value === "select_all");

    if (isSelectAll) {
      const selCountries = [...countries];
      setSelectedCountries(selCountries);
      setSelectedCities([]);
    } else {
      const selCountries = newSelected.map((s) => s.value);
      setSelectedCountries(selCountries);
      setSelectedCities([]);
    }
  };

  const onChangeCity = (selectedList: { label: string; value: string }[]) => {
    const cityValues = selectedList.map((item) => item.value);

    if (fromSettings && selectedDepartments.length > 0) {
      setSelectedDepartments([]);
    }
    filterChangedRef.current = true;
    setSelectedItems([]);
    // ✅ Normal behavior: just store exactly what user clicked
    setSelectedCities(cityValues);
  };
  const teamOptions = React.useMemo(() => {
    const inRoster = new Set<string>();
    users.forEach((u: any) =>
      String(u?.teamIds || "")
        .split(",")
        .forEach((id) => id && inRoster.add(id)),
    );
    return (teams || [])
      .filter((tm: any) => tm?.teamId && inRoster.has(tm.teamId))
      .map((tm: any) => ({ label: tm.name, value: tm.teamId }))
      .sort((a: any, b: any) =>
        String(a.label).localeCompare(String(b.label), undefined, { sensitivity: "base" }),
      );
  }, [teams, users]);
  const teamValue = teamOptions.filter((o: any) => selectedTeams.includes(o.value));
  const onChangeTeam = (selectedList: { label: string; value: string }[]) => {
    const values = selectedList.map((item) => item.value);
    filterChangedRef.current = true;
    setSelectedItems([]);
    setSelectedTeams(
      values.includes("select_all") ? teamOptions.map((o: any) => o.value) : values,
    );
  };
  const departmentOptions = [
    ...displayDepartmentList.map((d: any) => ({
      label: d.department,
      value: d.department,
    })),
  ];
  const departmentValue = selectedDepartments.map((d) => ({
    label: d,
    value: d,
  }));

  const onChangeDepartment = (
    selectedList: { label: string; value: string }[],
  ) => {
    const deptValues = selectedList.map((item) => item.value);

    if (fromSettings) {
      setSelectedCities([]); // Reset cities when department changes
      setSelectedCountries([]); // Reset countries when department changes
    }
    filterChangedRef.current = true;
    setSelectedItems([]); // Reset items when department changes

    if (deptValues.includes("select_all")) {
      // ✅ If "Select All" is chosen → select all departments (but not keep "select_all" in state)
      setSelectedDepartments(
        displayDepartmentList.map((d: any) => d.department),
      );
    } else {
      // ✅ Otherwise, keep normal selections
      setSelectedDepartments(deptValues);
    }
  };
  // Create location-filtered options ONLY when fromSettings is true
  // Otherwise show ALL users (for incident creation)
  const locationFilteredOptions = React.useMemo(() => {
    // If NOT from Settings, show ALL users
    if (!fromSettings) {
      return users.map((user) => ({
        label: user.title,
        value: user.userAadObjId,
        disabled: !user.hasLicense,
      }));
    }

    // If from Settings, apply location filters
    const filtered = users.filter((user) => {
      return (
        userMatchesLocationFilters(user, selectedCountries, selectedCities) &&
        (selectedDepartments.length === 0 ||
          selectedDepartments.includes(user.department))
      );
    });
    return filtered.map((user) => ({
      label: user.title,
      value: user.userAadObjId,
      disabled: !user.hasLicense,
    }));
  }, [
    users,
    selectedCountries,
    selectedCities,
    selectedDepartments,
    fromSettings,
  ]);

  const [userValue, setUserValue] = useState([]);

  const onChangeuser = (selected) => {
    setUserValue(selected);
  };
  const isFilterActive =
    selectedCountries.length > 0 ||
    selectedCities.length > 0 ||
    selectedDepartments.length > 0 ||
    selectedTeams.length > 0;

  const listFilteredUsers = React.useMemo(() => {
    if (fromSettings) return filteredUsers;
    const q = userSearchQuery.trim().toLowerCase();
    if (!q) return filteredUsers;
    return filteredUsers.filter((u: any) => {
      const title = String(u.title ?? "").toLowerCase();
      const email = String(u.email ?? "").toLowerCase();
      const upn = String(u.userPrincipalName ?? "").toLowerCase();
      return (
        title.includes(q) || email.includes(q) || upn.includes(q)
      );
    });
  }, [fromSettings, filteredUsers, userSearchQuery]);

  React.useEffect(() => {
    if (!openPopup) setUserSearchQuery("");
  }, [openPopup]);

  const isLocationFilterEnabled = !!(
    currTeamInfo?.FILTER_ENABLED || locationSource === "manual"
  );
  const isSettingsFilterEnabled = !!(fromSettings && isLocationFilterEnabled);

  return (
    <FluentProvider theme={userTheme}>
      <Toaster toasterId={toasterId} />
      <Dialog open={openPopup} modalType="modal">
        {/* <DialogTrigger disableButtonEnhancement>
                    <Button style={{ display: (fromSettings ? '' : 'none'), marginBottom: '1rem' }} appearance="primary" onClick={() => setOpen(true)} {...restoreFocusTargetAttribute}>
                        Setup emergency contacts
                    </Button>
                </DialogTrigger> */}
        <DialogSurface
          className={
            isSettingsFilterEnabled
              ? classes.recipientDialogSurfaceSettingsFilter
              : undefined
          }
          style={{
            ...(isSettingsFilterEnabled
              ? {
                  display: "flex",
                  flexDirection: "column",
                  maxHeight: "90vh",
                }
              : {}),
            minWidth:
              isSettingsFilterEnabled
                ? undefined
                : isLocationFilterEnabled
                  ? "75vw"
                  : "50vw",
          }}
        >
          <DialogBody
            id="recipientDB"
            ref={recipientDialogBodyRef}
            tabIndex={-1}
            className={
              isSettingsFilterEnabled ? classes.recipientDBSettingsFilter : undefined
            }
            style={{
              outline: "none", // focused on open; no focus ring on the container
              ...(fromSettings
                ? isSettingsFilterEnabled
                  ? {}
                  : {
                      display: "flex",
                      flexDirection: "column",
                      overflow: "hidden",
                      minHeight: "60vh",
                    }
                : { minHeight: "46vh" }),
            }}
          >
            <DialogTitle>
              {fromSettings
                ? t("selectEmergencyContacts")
                : dialogTitle ?? t("selectRecipients")}
            </DialogTitle>
            {/* Scrolls when the mapping table is taller than the dialog. */}
            <DialogContent
              style={{
                overflowY: fromSettings ? "auto" : "hidden",
                ...(fromSettings
                  ? { flex: 1, minHeight: 0 }
                  : {}),
              }}
            >
              {isLocationFilterEnabled ? (
                <div
                  className={"dvFilters"}
                  style={{ gap: fromSettings ? "15px" : "12px" }}
                >
                  {!fromSettings && teamOptions.length > 1 && (
                    <div style={{ width: "31%" }}>
                      <AutoPlacedMultiSelect
                        options={teamOptions}
                        value={teamValue}
                        onChange={onChangeTeam}
                        labelledBy="Select"
                        valueRenderer={(selected) => {
                          if (selected.length === 0) return t("filterByTeam");
                          return selected.length === 1
                            ? `1 ${t("teamSelected")}`
                            : `${selected.length} ${t("teamsSelected")}`;
                        }}
                      />
                    </div>
                  )}
                  <div
                    ref={primaryFilterControlRef}
                    style={{
                      width: fromSettings ? "100%" : "31%",
                    }}
                  >
                    <AutoPlacedMultiSelect
                      options={options}
                      value={selectedCountries.map((c) => ({
                        label: formatLocationFilterLabel(c, t),
                        value: c,
                      }))}
                      onChange={handleChange}
                      labelledBy="Select"
                      valueRenderer={(selected) => {
                        if (selected.length === 0) return t("filterByCountry");
                        return selected.length === 1
                          ? `1 ${t("countrySelected")}`
                          : `${selected.length} ${t("countriesSelected")}`;
                      }}
                    />

                    {/* <Dropdown
                    positioning={{
                      position: "below",
                      align: "start",
                      pinned: true,
                    }}
                    listbox={{
                      style: { maxHeight: "350px", overflowY: "auto" },
                    }}
                    placeholder="Country"
                    multiselect={!fromSettings}
                    selectedOptions={selectedCountries}
                    value={
                      selectedCountries.length > 0
                        ? fromSettings
                          ? selectedCountries[0]
                          : `${
                              selectedCountries.length -
                              (selectedCountries.indexOf("select_all") == -1
                                ? 0
                                : 1)
                            } selected`
                        : ""
                    }
                    onOptionSelect={(_, data) => {
                      if (fromSettings && selectedDepartments.length > 0) {
                        setSelectedDepartments([]); // Reset department when country changes
                      }
                      filterChangedRef.current = true;
                      setSelectedItems([]); // Reset selected items when department changes
                      if (data.optionValue === "select_all") {
                        let selCountries: any = [];
                        if (data.selectedOptions.indexOf("select_all") !== -1) {
                          selCountries = [...countries, "select_all"];
                        }
                        setSelectedCountries(selCountries);
                        setSelectedCities([]); // Reset city when country changes
                      } else {
                        let selCountries: any = data.selectedOptions;
                        if (data.selectedOptions.indexOf("select_all") !== -1) {
                          selCountries = selCountries.filter(
                            (c) => c !== "select_all"
                          );
                        }
                        setSelectedCountries(selCountries);
                        setSelectedCities([]); // Reset city when country changes
                      }
                    }}
                    style={{ minWidth: "31%" }}
                    {...restoreFocusTargetAttribute}
                  >
                    {!fromSettings && (
                      <Option key="country_select_all" value="select_all">
                        {t("selectAll")}
                      </Option>
                    )}
                    {countries.map((country) => (
                      <Option key={country} value={country}>
                        {country}
                      </Option>
                    ))}
                  </Dropdown> */}
                  </div>
                  <div
                    style={{
                      width: fromSettings ? "100%" : "31%",
                    }}
                  >
                    <AutoPlacedMultiSelect
                      options={optionCitities}
                      value={cityValue}
                      onChange={onChangeCity}
                      labelledBy="Select"
                      valueRenderer={(selected) => {
                        if (selected.length === 0) return t("filterByCity");
                        return selected.length === 1
                          ? `1 ${t("citySelected")}`
                          : `${selected.length} ${t("citiesSelected")}`;
                      }}
                    />
                  </div>
                  {/* <Dropdown
                    positioning={{
                      position: "below",
                      align: "start",
                      pinned: true,
                    }}
                    listbox={{
                      style: { maxHeight: "350px", overflowY: "auto" },
                    }}
                    placeholder="City"
                    multiselect
                    selectedOptions={selectedCities}
                    value={
                      selectedCities.length > 0
                        ? `${
                            selectedCities.length -
                            (selectedCities.indexOf("select_all") == -1 ? 0 : 1)
                          } selected`
                        : ""
                    }
                    onOptionSelect={(_, data) => {
                      if (fromSettings && selectedDepartments.length > 0) {
                        setSelectedDepartments([]); // Reset department when country changes
                      }
                      filterChangedRef.current = true;
                      setSelectedItems([]); // Reset selected items when department changes
                      if (data.optionValue === "select_all") {
                        let selCities: any = [];
                        if (data.selectedOptions.indexOf("select_all") !== -1) {
                          selCities = [
                            ...filteredCities.map((city) => city.city),
                            "select_all",
                          ];
                        }
                        setSelectedCities(selCities);
                      } else {
                        let selCities: any = data.selectedOptions;
                        if (data.selectedOptions.indexOf("select_all") !== -1) {
                          selCities = selCities.filter(
                            (c) => c !== "select_all"
                          );
                        }
                        setSelectedCities(selCities);
                      }
                    }}
                    style={{ minWidth: "31%" }}
                  >
                    <Option key="city_select_all" value="select_all">
                      {t("selectAll")}
                    </Option>
                    {filteredCities.map((city) => (
                      <Option key={city.city} value={city.city}>
                        {city.city}
                      </Option>
                    ))}
                  </Dropdown> */}
                  {fromSettings ? (
                    <>
                      <div
                        style={{
                          width: fromSettings ? "100%" : "31%",
                        }}
                      >
                        <AutoPlacedMultiSelect
                          options={locationFilteredOptions}
                          value={userValue}
                          onChange={onChangeuser}
                          labelledBy="Select"
                          valueRenderer={(selected) => {
                            if (selected.length === 0) return t("selectUser");
                            return selected.length === 1
                              ? `1 ${t("userSelected")}`
                              : `${selected.length} ${t("usersSelected")}`;
                          }}
                          filterOptions={(options, filter) => {
                            // ONLY apply special filtering when fromSettings is true
                            if (
                              fromSettings &&
                              filter &&
                              filter.trim() !== ""
                            ) {
                              // When searching in Settings: Search through ALL tenant users
                              const lowerFilter = filter.toLowerCase();
                              const allUserOptions = users.map((user) => ({
                                label: user.title,
                                value: user.userAadObjId,
                                disabled: !user.hasLicense,
                              }));
                              return allUserOptions.filter(
                                (option) =>
                                  option.label &&
                                  option.label
                                    .toLowerCase()
                                    .includes(lowerFilter),
                              );
                            }

                            // For incident creation OR no search: use default filtering
                            if (filter && filter.trim() !== "") {
                              const lowerFilter = filter.toLowerCase();
                              return options.filter(
                                (option) =>
                                  option.label &&
                                  option.label
                                    .toLowerCase()
                                    .includes(lowerFilter),
                              );
                            }

                            return options;
                          }}
                          disableSearch={false}
                        />
                      </div>
                      {/* <Dropdown
                        multiselect
                        placeholder="Select User(s)"
                        selectedOptions={selectedItems}
                        value={
                          selectedItems.length > 0
                            ? `${
                                selectedItems.length -
                                (selectedItems.indexOf("select_all") == -1
                                  ? 0
                                  : 1)
                              } selected`
                            : ""
                        }
                        onOptionSelect={(_, data) =>
                          setSelectedItems(data.selectedOptions)
                        }
                        style={{ minWidth: "31%" }}
                        {...restoreFocusTargetAttribute}
                      >
                        {filteredUsers.map((user) => (
                          <Option
                            key={user.userAadObjId}
                            value={user.userAadObjId}
                          >
                            {user.title}
                          </Option>
                        ))}
                      </Dropdown> */}
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          flexShrink: 0,
                        }}
                      >
                        <Button
                          disabled={
                            userValue.length === 0 ||
                            (departmentValue.length === 0 &&
                              cityValue.length === 0 &&
                              selectedCountries.length === 0)
                          }
                          appearance="primary"
                          className={classes.addButton}
                          onClick={handleAddRow}
                          style={{ margin: "0px", minWidth: 40 }}
                          {...restoreFocusTargetAttribute}
                          icon={<Add20Regular />}
                        />
                        <Popover
                          open={emergencyContactsFilterOpen}
                          onOpenChange={(_, data) => {
                            setEmergencyContactsFilterOpen(data.open);
                            if (!data.open) {
                              setEmergencyContactsFilterOptionsSearch("");
                              setEmergencyCountryFilterExpanded(false);
                              setEmergencyCityFilterExpanded(false);
                            }
                          }}
                          positioning={{ position: "below", align: "end" }}
                        >
                          <PopoverTrigger disableButtonEnhancement>
                            <Tooltip
                              content={t("filterBy")}
                              relationship="label"
                              positioning="below"
                            >
                              <Button
                                appearance="subtle"
                                icon={<DataFunnel24Regular />}
                                aria-label={t("filterBy")}
                                aria-pressed={emergencyContactsFilterActive}
                                style={
                                  emergencyContactsFilterActive
                                    ? {
                                        backgroundColor:
                                          "var(--colorNeutralBackground3Pressed)",
                                      }
                                    : undefined
                                }
                              />
                            </Tooltip>
                          </PopoverTrigger>
                          <PopoverSurface
                            style={{
                              minWidth: 280,
                              maxHeight: 360,
                              overflowY: "auto",
                            }}
                          >
                            <div
                              style={{
                                padding: 8,
                                display: "flex",
                                flexDirection: "column",
                                gap: 16,
                              }}
                            >
                              <Field>
                                <SearchBox
                                  appearance="outline"
                                  placeholder={t("searchFilterOptions")}
                                  value={emergencyContactsFilterOptionsSearch}
                                  onChange={(_, data) =>
                                    setEmergencyContactsFilterOptionsSearch(
                                      data?.value ?? "",
                                    )
                                  }
                                />
                              </Field>

                              {(!ecFilterQ ||
                                filteredEmergencyTableCountries.length > 0) && (
                                <div>
                                  <div
                                    style={{
                                      fontWeight: 600,
                                      marginBottom: 6,
                                      fontSize: 12,
                                    }}
                                  >
                                    {t("country")}
                                  </div>
                                  <div
                                    style={{
                                      display: "flex",
                                      flexDirection: "column",
                                      gap: 4,
                                    }}
                                  >
                                    {(emergencyCountryFilterExpanded
                                      ? filteredEmergencyTableCountries
                                      : filteredEmergencyTableCountries.slice(
                                          0,
                                          EMERGENCY_FILTER_INITIAL,
                                        )
                                    ).map((val) => (
                                      <Checkbox
                                        key={val}
                                        label={formatLocationFilterLabel(val, t)}
                                        checked={emergencyContactsFilterCountries.includes(
                                          val,
                                        )}
                                        onChange={() =>
                                          toggleEmergencyContactsFilter(
                                            "country",
                                            val,
                                          )
                                        }
                                      />
                                    ))}
                                    {filteredEmergencyTableCountries.length ===
                                      0 && (
                                      <span
                                        style={{
                                          color: tokens.colorNeutralForeground2,
                                          fontSize: 12,
                                        }}
                                      >
                                        {t("noCountryAvailable")}
                                      </span>
                                    )}
                                    {filteredEmergencyTableCountries.length >
                                      EMERGENCY_FILTER_INITIAL && (
                                      <Link
                                        onClick={() =>
                                          setEmergencyCountryFilterExpanded(
                                            (prev) => !prev,
                                          )
                                        }
                                        style={{
                                          fontSize: 12,
                                          cursor: "pointer",
                                        }}
                                      >
                                        {emergencyCountryFilterExpanded
                                          ? t("showLess")
                                          : t("showMore")}
                                      </Link>
                                    )}
                                  </div>
                                </div>
                              )}

                              {(!ecFilterQ ||
                                filteredEmergencyTableCities.length > 0) && (
                                <Divider />
                              )}
                              {(!ecFilterQ ||
                                filteredEmergencyTableCities.length > 0) && (
                                <div>
                                  <div
                                    style={{
                                      fontWeight: 600,
                                      marginBottom: 6,
                                      fontSize: 12,
                                    }}
                                  >
                                    {t("city")}
                                  </div>
                                  <div
                                    style={{
                                      display: "flex",
                                      flexDirection: "column",
                                      gap: 4,
                                    }}
                                  >
                                    {(emergencyCityFilterExpanded
                                      ? filteredEmergencyTableCities
                                      : filteredEmergencyTableCities.slice(
                                          0,
                                          EMERGENCY_FILTER_INITIAL,
                                        )
                                    ).map((val) => (
                                      <Checkbox
                                        key={val}
                                        label={formatLocationFilterLabel(val, t)}
                                        checked={emergencyContactsFilterCities.includes(
                                          val,
                                        )}
                                        onChange={() =>
                                          toggleEmergencyContactsFilter(
                                            "city",
                                            val,
                                          )
                                        }
                                      />
                                    ))}
                                    {filteredEmergencyTableCities.length ===
                                      0 && (
                                      <span
                                        style={{
                                          color: tokens.colorNeutralForeground2,
                                          fontSize: 12,
                                        }}
                                      >
                                        {t("noCityAvailable")}
                                      </span>
                                    )}
                                    {filteredEmergencyTableCities.length >
                                      EMERGENCY_FILTER_INITIAL && (
                                      <Link
                                        onClick={() =>
                                          setEmergencyCityFilterExpanded(
                                            (prev) => !prev,
                                          )
                                        }
                                        style={{
                                          fontSize: 12,
                                          cursor: "pointer",
                                        }}
                                      >
                                        {emergencyCityFilterExpanded
                                          ? t("showLess")
                                          : t("showMore")}
                                      </Link>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          </PopoverSurface>
                        </Popover>
                      </div>
                    </>
                  ) : (
                    <>
                      <div style={{ width: fromSettings ? "100%" : "31%" }}>
                        <AutoPlacedMultiSelect
                          options={departmentOptions}
                          value={departmentValue}
                          onChange={onChangeDepartment}
                          labelledBy="Select"
                          valueRenderer={(selected) => {
                            if (selected.length === 0)
                              return t("filterByDepartment");
                            return selected.length === 1
                              ? `1 ${t("departmentSelected")}`
                              : `${selected.length} ${t("departmentsSelected")}`;
                          }}
                        />
                      </div>
                      <div
                        style={{
                          width: "31%",
                          minWidth: "120px",
                        }}
                      >
                        <AutoPlacedMultiSelect
                          hasSelectAll={false}
                          className="saved-filter-select"
                          options={savedFilters.map((f: any) => ({
                            label:
                              f.filterName ||
                              f.FILTER_NAME ||
                              f.FilterName ||
                              String(f.id ?? f.ID ?? f.Id ?? ""),
                            value: String(f.id ?? f.ID ?? f.Id ?? ""),
                          }))}
                          value={
                            selectedSavedFilterId != null
                              ? [
                                  {
                                    label:
                                      savedFilters.find(
                                        (x: any) =>
                                          (x.id ?? x.ID ?? x.Id) ===
                                          selectedSavedFilterId,
                                      )?.filterName ||
                                      savedFilters.find(
                                        (x: any) =>
                                          (x.id ?? x.ID ?? x.Id) ===
                                          selectedSavedFilterId,
                                      )?.FILTER_NAME ||
                                      savedFilters.find(
                                        (x: any) =>
                                          (x.id ?? x.ID ?? x.Id) ===
                                          selectedSavedFilterId,
                                      )?.FilterName ||
                                      "",
                                    value: String(selectedSavedFilterId),
                                  },
                                ]
                              : []
                          }
                          onChange={handleSelectSavedFilter}
                          labelledBy="Select"
                          valueRenderer={(selected) => {
                            if (selected.length === 0) return t("savedFilters");
                            const label =
                              selected[0]?.label ?? t("savedFilters");
                            const str = String(label);
                            return str.length > 35
                              ? `${str.slice(0, 35)}...`
                              : str;
                          }}
                          overrideStrings={{
                            selectSomeItems: t("savedFilters"),
                          }}
                          ItemRenderer={SavedFilterItemRenderer}
                        />
                      </div>
                      <div
                        style={{
                          display: "flex",
                          gap: "4px",
                          alignItems: "center",
                        }}
                      >
                        {selectedSavedFilterId != null && (
                          <Tooltip
                            content={t("deleteFilter") || "Delete filter"}
                            relationship="label"
                          >
                            <span>
                              <Button
                                icon={<Delete20Regular />}
                                appearance="subtle"
                                onClick={handleDeleteSavedFilter}
                                aria-label={t("deleteFilter") || "Delete filter"}
                              />
                            </span>
                          </Tooltip>
                        )}
                        <Tooltip content={t("saveFilter")} relationship="label">
                          <span>
                            <Button
                              ref={saveFilterTriggerRef}
                              icon={<Save20Regular />}
                              appearance="subtle"
                              disabled={saveFilterDisabled}
                              onClick={handleSaveFilterClick}
                              aria-label={t("saveFilter")}
                            />
                          </span>
                        </Tooltip>
                      </div>
                    </>
                  )}

                  {/* <Dropdown
                    //   positioning={{
                    //     position: "below",
                    //     align: "start",
                    //     pinned: true,
                    //   }}
                    //   listbox={{
                    //     style: { maxHeight: "350px", overflowY: "auto" },
                    //   }}
                    //   placeholder="Department"
                    //   multiselect
                    //   selectedOptions={selectedDepartments}
                    //   value={
                    //     selectedDepartments.length > 0
                    //       ? `${
                    //           selectedDepartments.length -
                    //           (selectedDepartments.indexOf("select_all") == -1
                    //             ? 0
                    //             : 1)
                    //         } selected`
                    //       : ""
                    //   }
                    //   onOptionSelect={(_, data) => {
                    //     if (fromSettings) {
                    //       setSelectedCities([]); // Reset country when department changes
                    //       setSelectedCountries([]); // Reset country when department changes
                    //     }
                    //     setSelectedItems([]); // Reset selected items when department changes
                    //     if (data.optionValue === "select_all") {
                    //       let selDepartments: any = [];
                    //       if (
                    //         data.selectedOptions.indexOf("select_all") !== -1
                    //       ) {
                    //         selDepartments = [
                    //           ...displayDepartmentList.map(
                    //             (dept: any) => dept.department
                    //           ),
                    //           "select_all",
                    //         ];
                    //       }
                    //       setSelectedDepartments(selDepartments);
                    //     } else {
                    //       let selDepartments: any = data.selectedOptions;
                    //       if (
                    //         data.selectedOptions.indexOf("select_all") !== -1
                    //       ) {
                    //         selDepartments = selDepartments.filter(
                    //           (c) => c !== "select_all"
                    //         );
                    //       }
                    //       setSelectedDepartments(selDepartments);
                    //     }
                    //   }}
                    //   style={{ minWidth: "33%" }}
                    //   {...restoreFocusTargetAttribute}
                    // >
                    //   <Option key="depts_select_all" value="select_all">
                    //     Select All
                    //   </Option>
                    //   {displayDepartmentList.map((dept: any) => (
                    //     <Option key={dept.department} value={dept.department}>
                    //       {dept.department}
                    //     </Option>
                    //   ))}
                    // </Dropdown> */}
                </div>
              ) : !fromSettings && teamOptions.length > 1 ? (
                // Location filter off: still offer the team filter on its own.
                <div className={"dvFilters"} style={{ gap: "12px" }}>
                  <div style={{ width: "31%" }}>
                    <AutoPlacedMultiSelect
                      options={teamOptions}
                      value={teamValue}
                      onChange={onChangeTeam}
                      labelledBy="Select"
                      valueRenderer={(selected) => {
                        if (selected.length === 0) return t("filterByTeam");
                        return selected.length === 1
                          ? `1 ${t("teamSelected")}`
                          : `${selected.length} ${t("teamsSelected")}`;
                      }}
                    />
                  </div>
                </div>
              ) : (
                <></>
              )}

              {!fromSettings && (
              <div className="selectBoxWrapper">
                <Field
                  //label={t("searchUsersByNameOrEmail")}
                  style={{ marginBottom: "8px" }}
                >
                  <SearchBox
                    value={userSearchQuery}
                    onChange={(_, d) => setUserSearchQuery(d.value)}
                    placeholder={t("searchUsersByNameOrEmail")}
                    aria-label={t("searchUsersByNameOrEmail")}
                  />
                </Field>
                {isFilterActive && filteredUsers.length === 0 && (
                  <div className="filter-empty-wrapper">
                    <span className="filter-empty-state">
                      0 users match filters
                    </span>
                  </div>
                )}
                {filteredUsers.length > 0 &&
                  listFilteredUsers.length === 0 &&
                  userSearchQuery.trim() !== "" && (
                    <div className="filter-empty-wrapper">
                      <span className="filter-empty-state">
                        {t("noUsersMatchSearch")}
                      </span>
                    </div>
                  )}
                  <Checkbox
                    label={
                      <span
                        style={{ marginLeft: "-9px", color: tokens.colorNeutralForeground1 }}
                      >
                        {t("selectAll")} ({selectedItems.length} {t("selected")}
                        )
                      </span>
                    }
                    style={{ marginLeft: "-4px" }}
                    id="selectAllCheckbox"
                    onClick={(e: any) => {
                      if (e.target.checked) {
                        const allLicensedUserIds = filteredUsers
                          .filter((user) => user.hasLicense)
                          .map((user) => user.userAadObjId);
                        setSelectedItems(allLicensedUserIds);
                      } else {
                        setSelectedItems([]);
                      }
                    }}
                    checked={filteredUsers
                      .filter((user) => user.hasLicense)
                      .map((user) => user.userAadObjId)
                      .every((id) => selectedItems.includes(id))}
                  />
                  <List
                    selectionMode="multiselect"
                    selectedItems={selectedItems}
                    onSelectionChange={(_, data) => {
                      // Ensure we only keep IDs that are in filteredUsers and have licenses
                      const validSelectedItems = Array.from(
                        data.selectedItems,
                      ).filter((id) =>
                        filteredUsers.some(
                          (user) => user.userAadObjId === id && user.hasLicense,
                        ),
                      );
                      setSelectedItems(validSelectedItems);
                    }}
                    aria-label="People example"
                  >
                    {listFilteredUsers.map((user) => {
                      const displayEmail =
                        typeof user.email === "string" && user.email.trim()
                          ? user.email.trim()
                          : typeof user.userPrincipalName === "string" &&
                              user.userPrincipalName.trim()
                            ? user.userPrincipalName.trim()
                            : "";
                      const listAriaLabel = displayEmail
                        ? `${user.title}, ${displayEmail}`
                        : user.title;
                      return (
                        <ListItem
                          className={!user.hasLicense ? "disable" : ""}
                          key={user.userAadObjId}
                          value={user.userAadObjId}
                          aria-label={listAriaLabel}
                          checkmark={{
                            "aria-label": user.userAadObjId,
                            disabled: !user.hasLicense,
                          }}
                        >
                          <Text>
                            <span style={{ color: tokens.colorNeutralForeground1 }}>
                              {user.title}
                            </span>
                            {displayEmail ? (
                              <span
                                style={{
                                  color: tokens.colorNeutralForeground1,
                                  fontWeight: 400,
                                }}
                              >
                                {" "}
                                ({displayEmail})
                              </span>
                            ) : null}
                          </Text>
                        </ListItem>
                      );
                    })}
                  </List>
                </div>
              )}

              {fromSettings && (
                <>
                  <Table
                 tabIndex={-1}
                  className={classes.table}
                  aria-label="Location-based Emergency Contacts"
                  style={{
                    width: "calc(100% - 12px)",
                    minWidth: "365px !important",
                    marginTop: "25px",
                  }}
                >
                  <TableHeader>
                    <TableRow>
                      <TableHeaderCell
                        style={{ width: "20%" }}
                        aria-sort={getAriaSort("country")}
                      >
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={() => handleHeaderSort("country")}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleHeaderSort("country");
                            }
                          }}
                          style={{
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            userSelect: "none",
                          }}
                          aria-label={
                            sortColumn === "country"
                              ? `${t("country")} ${sortDirection === "asc" ? "ascending" : "descending"}`
                              : t("country")
                          }
                        >
                          {t("country")}
                          {getSortIndicator("country") && (
                            <span aria-hidden>{getSortIndicator("country")}</span>
                          )}
                        </span>
                      </TableHeaderCell>
                      <TableHeaderCell
                        style={{ width: "20%" }}
                        aria-sort={getAriaSort("city")}
                      >
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={() => handleHeaderSort("city")}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleHeaderSort("city");
                            }
                          }}
                          style={{
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            userSelect: "none",
                          }}
                          aria-label={
                            sortColumn === "city"
                              ? `${t("city")} ${sortDirection === "asc" ? "ascending" : "descending"}`
                              : t("city")
                          }
                        >
                          {t("city")}
                          {getSortIndicator("city") && (
                            <span aria-hidden>{getSortIndicator("city")}</span>
                          )}
                        </span>
                      </TableHeaderCell>
                      {/* <TableHeaderCell style={{ width: '20%' }}>Department</TableHeaderCell> */}
                      <TableHeaderCell
                        style={{ width: "45%" }}
                        aria-sort={getAriaSort("contacts")}
                      >
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={() => handleHeaderSort("contacts")}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleHeaderSort("contacts");
                            }
                          }}
                          style={{
                            cursor: "pointer",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            userSelect: "none",
                          }}
                          aria-label={
                            sortColumn === "contacts"
                              ? `${t("contacts")} ${sortDirection === "asc" ? "ascending" : "descending"}`
                              : t("contacts")
                          }
                        >
                          {t("contacts")}
                          {getSortIndicator("contacts") && (
                            <span aria-hidden>{getSortIndicator("contacts")}</span>
                          )}
                        </span>
                      </TableHeaderCell>
                      <TableHeaderCell></TableHeaderCell>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedTableRows.map((row) => {
                      const isAllAll = isAllAllRow(row);
                      return (
                        <TableRow key={row.id} tabIndex={0}>
                          <TableCell
                            aria-label={
                              row.country
                                ? formatLocationFilterLabel(row.country, t)
                                : t("noCountry")
                            }
                            tabIndex={0}
                          >
                            {row.country ? (
                              formatLocationFilterLabel(row.country, t)
                            ) : (
                              <span style={{ color: "#888" }}>-</span>
                            )}
                          </TableCell>
                          <TableCell
                            aria-label={
                              row.city
                                ? formatLocationFilterLabel(row.city, t)
                                : t("noCity")
                            }
                            tabIndex={0}
                          >
                            {row.city ? (
                              formatLocationFilterLabel(row.city, t)
                            ) : (
                              <span style={{ color: "#888" }}>-</span>
                            )}
                          </TableCell>
                          <TableCell aria-label={t("contacts")} tabIndex={0}>
                            {row.isEditing ? (
                              <AutoPlacedMultiSelect
                                className="usermultidrop"
                                options={
                                  // Default: Show only location-filtered users + selected users
                                  getFilteredUsers(row).map((user) => ({
                                    label: user.title,
                                    value: user.userAadObjId,
                                    disabled: !user.hasLicense,
                                  }))
                                }
                                value={
                                  row.users
                                    ? row.users
                                        .map((userId: string) => {
                                          const user = users.find(
                                            (u) => u.userAadObjId === userId,
                                          );
                                          return user
                                            ? {
                                                label: user.title,
                                                value: userId,
                                              }
                                            : null;
                                        })
                                        .filter(Boolean)
                                    : []
                                }
                                onChange={(selected: any[]) => {
                                  handleTableChange(
                                    row.id,
                                    "users",
                                    selected.map((s: any) => s.value),
                                  );
                                }}
                                labelledBy={t("selectContacts")}
                                valueRenderer={(selected: any[]) => {
                                  if (selected.length === 0)
                                    return t("selectContacts");
                                  return selected.length === 1
                                    ? `1 ${t("userSelected")}`
                                    : `${selected.length} ${t("usersSelected")}`;
                                }}
                                filterOptions={(
                                  options: any[],
                                  filter: string,
                                ) => {
                                  // ONLY apply special filtering when fromSettings is true
                                  if (
                                    fromSettings &&
                                    filter &&
                                    filter.trim() !== ""
                                  ) {
                                    // When searching in Settings: Search through ALL tenant users
                                    const lowerFilter = filter.toLowerCase();
                                    const allUserOptions = users.map(
                                      (user) => ({
                                        label: user.title,
                                        value: user.userAadObjId,
                                        disabled: !user.hasLicense,
                                      }),
                                    );
                                    return allUserOptions.filter(
                                      (option: any) =>
                                        option.label &&
                                        option.label
                                          .toLowerCase()
                                          .includes(lowerFilter),
                                    );
                                  }

                                  // For incident creation OR no search: use default filtering
                                  if (filter && filter.trim() !== "") {
                                    const lowerFilter = filter.toLowerCase();
                                    return options.filter(
                                      (option: any) =>
                                        option.label &&
                                        option.label
                                          .toLowerCase()
                                          .includes(lowerFilter),
                                    );
                                  }

                                  return options;
                                }}
                                disableSearch={false}
                              />
                            ) : (
                              <>
                                {row.users
                                  .map((cid) => {
                                    return (
                                      users.find((u) => u.userAadObjId === cid)
                                        ?.title || ""
                                    );
                                  })
                                  .join(", ") || (
                                  <span style={{ color: "#888" }}>-</span>
                                )}
                              </>
                            )}
                          </TableCell>
                          <TableCell>
                            {row.isEditing ? (
                              <>
                                <Tooltip
                                  content={t("save")}
                                  relationship="label"
                                >
                                  <Button
                                    icon={<Save20Regular />}
                                    appearance="primary"
                                    className={classes.actionButton}
                                    onClick={() => handleSaveRow(row.id)}
                                    aria-label={t("save")}
                                  />
                                </Tooltip>
                                <Tooltip
                                  content={t("delete")}
                                  relationship="label"
                                >
                                  <Button
                                    icon={<Delete20Regular />}
                                    appearance="subtle"
                                    onClick={() => handleDelete(row.id)}
                                    aria-label={t("delete")}
                                    disabled={isAllAll}
                                  />
                                </Tooltip>
                              </>
                            ) : (
                              <>
                                <Tooltip
                                  content={t("edit")}
                                  relationship="label"
                                >
                                  <Button
                                    icon={<Edit20Regular />}
                                    appearance="subtle"
                                    className={classes.actionButton}
                                    onClick={() => handleEdit(row.id)}
                                    aria-label={t("edit")}
                                  />
                                </Tooltip>
                                <Tooltip
                                  content={t("delete")}
                                  relationship="label"
                                >
                                  <Button
                                    icon={<Delete20Regular />}
                                    appearance="subtle"
                                    onClick={() => {
                                      setRowToDelete(row.id);
                                      setDeleteDialogOpen(true);
                                    }}
                                    aria-label={t("delete")}
                                    disabled={isAllAll}
                                  />
                                </Tooltip>
                              </>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                </>
              )}
            </DialogContent>
            <DialogActions
              style={
                fromSettings
                  ? { justifyContent: "flex-end", width: "100%" }
                  : undefined
              }
            >
              <Button
                appearance="secondary"
                onClick={() => {
                  if (fromSettings) {
                    onSave(tableRows);
                  }
                  onClose();
                  setFirstclick(false);
                }}
                {...restoreFocusTargetAttribute}
              >
                {fromSettings ? t("close") : t("cancel")}
              </Button>
              {!fromSettings && (
                <Button
                  appearance="primary"
                  onClick={handleSave}
                  {...restoreFocusTargetAttribute}
                >
                  {t("continue")}
                </Button>
              )}
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
      <Dialog
        open={deleteDialogOpen}
        onOpenChange={(_, data) => setDeleteDialogOpen(data.open)}
      >
        <DialogSurface>
          <DialogBody>
            <DialogTitle>{t("confirmDelete")}</DialogTitle>
            <DialogContent>
              {t("areYouSureYouWantToDeleteThisMapping")}
            </DialogContent>
            <DialogActions>
              <Button
                appearance="secondary"
                onClick={() => setDeleteDialogOpen(false)}
              >
                {t("cancel")}
              </Button>
              <Button
                appearance="primary"
                onClick={() => {
                  const id = rowToDelete;
                  setDeleteDialogOpen(false);
                  setRowToDelete(null);
                  if (id !== null) {
                    void handleDelete(id);
                  }
                }}
              >
                {t("delete")}
              </Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
      <Dialog
        open={saveFilterDialogOpen}
        onOpenChange={(_, data) => {
          if (data.open) {
            setSaveFilterDialogOpen(true);
            return;
          }
          closeSaveFilterDialog();
        }}
      >
        <DialogSurface>
          <DialogBody>
            <DialogTitle>{t("saveFilter")}</DialogTitle>
            <DialogContent>
              <Field>
                <Input
                  ref={saveFilterNameInputRef}
                  value={saveFilterName}
                  onChange={(_, v) => setSaveFilterName(v.value)}
                  placeholder={t("filterName")}
                  maxLength={70}
                />
              </Field>{" "}
            </DialogContent>
            <DialogActions>
              <Button
                appearance="secondary"
                onClick={closeSaveFilterDialog}
              >
                {t("cancel")}
              </Button>
              <Button
                appearance="primary"
                disabled={!saveFilterName?.trim() || saveFilterLoading}
                onClick={handleSaveFilterSubmit}
              >
                {t("save")}
              </Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>
      <Dialog open={alertDialogOpen} modalType="alert">
        <DialogSurface>
          <DialogBody>
            <DialogTitle>{t("duplicateMapping")}</DialogTitle>
            <DialogContent>{alertDialogText}</DialogContent>
          </DialogBody>
        </DialogSurface>
      </Dialog>
    </FluentProvider>
  );
};

export default RecipientSelectorPopup;
