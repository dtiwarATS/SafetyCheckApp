import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  tokens, Button, DialogActions, Input, Label, Radio, RadioGroup, Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow, Tooltip } from "@fluentui/react-components";
import { Add20Regular, Delete20Regular } from "@fluentui/react-icons";
import { useTranslation, isDefaultTranslationValue } from "../utils/translations";

interface ResponseOption {
    id: number;
    option: string;
    color: string;
}

interface ResponseOptionsConfigProps {
    initialOptions?: ResponseOption[];
    initialDisplayType: any;
    onSave: (options: ResponseOption[], displayType: string) => void;
    onClose: () => void;
}

const defaultColors = ["#4CAF50", "#F44336", "#2196F3", "#FF9800", "#9C27B0"];

export const ResponseOptionsConfig: React.FC<ResponseOptionsConfigProps> = ({
    initialOptions,
    initialDisplayType = "buttons",
    onSave,
    onClose,
}) => {
    const { t, language, getEnglishValue, getCachedValuesForKey } = useTranslation();
    const resolveOptions = (opts?: ResponseOption[]) => {
        const source =
            opts && opts.length > 0
                ? opts
                : [
                      { id: 1, option: t("iAmSafe"), color: "#4CAF50" },
                      { id: 2, option: t("iNeedAssistance"), color: "#F44336" },
                  ];
        return source.map((opt) => {
            const text = opt?.option ?? "";
            if (
                isDefaultTranslationValue(
                    "iAmSafe",
                    text,
                    getEnglishValue("iAmSafe"),
                    getCachedValuesForKey("iAmSafe"),
                )
            ) {
                return { ...opt, option: t("iAmSafe") };
            }
            if (
                isDefaultTranslationValue(
                    "iNeedAssistance",
                    text,
                    getEnglishValue("iNeedAssistance"),
                    getCachedValuesForKey("iNeedAssistance"),
                )
            ) {
                return { ...opt, option: t("iNeedAssistance") };
            }
            if (
                isDefaultTranslationValue(
                    "acknowledged",
                    text,
                    getEnglishValue("acknowledged"),
                    getCachedValuesForKey("acknowledged"),
                )
            ) {
                return { ...opt, option: t("acknowledged") };
            }
            return opt;
        });
    };

    const [displayType, setDisplayType] = useState<string>(initialDisplayType);
    const [options, setOptions] = useState<ResponseOption[]>(() =>
        resolveOptions(initialOptions),
    );
    const [hasTriedSave, setHasTriedSave] = useState(false);
    const optionInputRefs = useRef<Array<HTMLInputElement | null>>([]);

    useEffect(() => {
        setOptions(resolveOptions(initialOptions));
        setDisplayType(initialDisplayType);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [initialOptions, initialDisplayType, language]);

    const isBlank = (value: string | undefined | null) =>
        !value || value.trim().length === 0;

    const isAnyBlank = useMemo(
        () => options.some((o) => isBlank(o.option)),
        [options],
    );

    const handleOptionChange = (index: number, value: string) => {
        const updated = [...options];
        updated[index].option = value;
        setOptions(updated);
        if (hasTriedSave && !updated.some((o) => isBlank(o.option))) {
            setHasTriedSave(false);
        }
    };

    const handleColorChange = (index: number, color: string) => {
        const updated = [...options];
        updated[index].color = color;
        setOptions(updated);
    };

    const addOption = () => {
        // Don't immediately show validation on Add; only show after a failed Save attempt.
        setHasTriedSave(false);
        setOptions((prev) => {
            const next = [
                ...prev,
                {
                    id: prev.length + 1,
                    option: "",
                    color: defaultColors[prev.length % defaultColors.length],
                },
            ];
            // Focus the newly added row's input for keyboard users.
            setTimeout(() => {
                const idx = next.length - 1;
                optionInputRefs.current[idx]?.focus();
            }, 0);
            return next;
        });
    };

    const removeOption = (index: number) => {
        setOptions(options.filter((_, i) => i !== index));
    };

    const handleSave = () => {
        if (options.some((o) => isBlank(o.option))) {
            setHasTriedSave(true);
            return false;
        }
        onSave(options, displayType);
        return true;
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div style={{ marginBottom: 10, display: "flex", alignItems: "center", justifyContent: "space-between",marginTop:2 }}>
                <div style={{ display: "flex", alignItems: "center" }}>
                    <Label>{t("displayResponsesAs")}</Label>
                    <RadioGroup
                        layout="horizontal"
                        value={displayType}
                        onChange={(_, data) => setDisplayType(data.value)}
                    >
                        <Radio value="buttons" label={t("buttons")} />
                        <Radio value="dropdown" label={t("dropdown")} />
                    </RadioGroup>
                </div>
                <Button appearance="primary" onClick={addOption} disabled={options.length == 5}>
                    {t("add")}
                </Button>
            </div>
            <div style={{ background: tokens.colorNeutralBackground1, color: tokens.colorNeutralForeground1, borderRadius: 8, padding: 0, border: "1px solid " + tokens.colorNeutralStroke1 }}>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHeaderCell style={{ width: '75%', color: tokens.colorNeutralForeground1 }}>{t("responseText")}</TableHeaderCell>
                            <TableHeaderCell style={{ width: '15%', color: tokens.colorNeutralForeground1 }}>{t("color")}</TableHeaderCell>
                            <TableHeaderCell></TableHeaderCell>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {options.map((option, idx) => (
                            <TableRow key={option.id}>
                                <TableCell>
                                    <div style={{ display: "flex", flexDirection: "column" }}>
                                        <Input
                                            style={{ width: '100%' }}
                                            value={option.option}
                                            onChange={e => handleOptionChange(idx, e.target.value)}
                                            placeholder={t("enterResponseText")}
                                            maxLength={30}
                                            ref={(el) => {
                                                optionInputRefs.current[idx] = (el as any)?.querySelector
                                                    ? (el as any).querySelector("input")
                                                    : (el as any);
                                            }}
                                        />
                                        {hasTriedSave && isBlank(option.option) && (
                                            <Label style={{ color: "red" }}>
                                                {t("responseTextIsRequired")}
                                            </Label>
                                        )}
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <Tooltip content={option.color ? option.color : "None"} relationship={"label"}>
                                        <input
                                            type="color"
                                            value={option.color || "#e0e0e0"}
                                            onChange={e => handleColorChange(idx, e.target.value)}
                                            style={{ width: 36, height: 28, border: "none", background: "none" }}
                                        />
                                    </Tooltip>
                                    {!option.color && (
                                        <span style={{ fontSize: 12, color: tokens.colorNeutralForeground2, marginLeft: 4 }}></span>
                                    )}
                                </TableCell>
                                <TableCell>
                                    {option.id > 2 ? <Tooltip content={t("delete")} relationship={"label"}>
                                        <Button
                                            icon={<Delete20Regular />}
                                            appearance="subtle"
                                            onClick={() => removeOption(idx)}
                                            aria-label={t("delete")}
                                        /> 
                                    </Tooltip> : null}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
            <DialogActions style={{ marginTop: 24, justifyContent: "flex-end" }}>
                <Button appearance="secondary" onClick={onClose}>
                    {t("close")}
                </Button>
                <Button
                    appearance="primary"
                    onClick={() => {
                        if (handleSave()) onClose();
                    }}
                    style={{ marginLeft: 8 }}
                >
                    {t("save")}
                </Button>
            </DialogActions>
        </div>
    );
};

export default ResponseOptionsConfig; 