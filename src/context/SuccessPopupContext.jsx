import {
  createContext,
  useContext,
  useState,
  useCallback,
} from "react";

import BookingSuccessPopup from "../components/BookingSuccessPopup";
import { useActionPopup } from "./ActionPopupContext";

const SuccessPopupContext = createContext(null);

function getPopupType(message) {
  const text = String(message).toLowerCase();

  if (/\b(failed|failure|error|unsuccessful)\b/.test(text)) {
    return "error";
  }

  if (/\b(restored|recovered)\b/.test(text)) {
    return "restore";
  }

  if (
    /\b(delete|deleted|removed|deletion)\b/.test(text) ||
    /\b(recycle bin|trash)\b/.test(text)
  ) {
    return "delete";
  }

  if (/\b(rejected|declined)\b/.test(text)) {
    return "reject";
  }

  if (/\b(approved|accepted)\b/.test(text)) {
    return "approve";
  }

  if (/\b(exported|downloaded)\b/.test(text)) {
    return "export";
  }

  if (
    /\bpayment\b/.test(text) &&
    /\b(recorded|received|added|successful|successfully|completed|saved)\b/.test(text)
  ) {
    return "payment";
  }

  if (/\b(updated|edited|modified|rescheduled)\b/.test(text)) {
    return "update";
  }

  if (
    /\b(booked|booking)\b/.test(text) &&
    /\b(successful|successfully|confirmed|completed|booked)\b/.test(text)
  ) {
    return "booking";
  }

  if (/\b(added|created|inserted|registered)\b/.test(text)) {
    return "add";
  }

  return "save";
}

export function SuccessPopupProvider({ children }) {
  const showActionPopup = useActionPopup();

  const [popup, setPopup] = useState({
    isOpen: false,
    message: "",
    id: 0,
  });

  const showSuccess = useCallback(
    (message = "Operation Successful!", explicitType) => {
      const type = explicitType || getPopupType(message);

      if (type === "booking") {
        setPopup((previous) => ({
          isOpen: true,
          message,
          id: previous.id + 1,
        }));

        return;
      }

      setPopup((previous) => ({
        ...previous,
        isOpen: false,
      }));

      const isRecycleBin =
        type === "delete" &&
        /\b(recycle bin|trash)\b/i.test(message);

      showActionPopup(type, {
        message,
        ...(isRecycleBin
          ? { title: "Moved to Recycle Bin!" }
          : {}),
      });
    },
    [showActionPopup]
  );

  const closeSuccess = useCallback(() => {
    setPopup((previous) => ({
      ...previous,
      isOpen: false,
    }));
  }, []);

  return (
    <SuccessPopupContext.Provider value={showSuccess}>
      {children}

      <BookingSuccessPopup
        key={popup.id}
        isOpen={popup.isOpen}
        message={popup.message}
        onClose={closeSuccess}
      />
    </SuccessPopupContext.Provider>
  );
}

export function useSuccessPopup() {
  const context = useContext(SuccessPopupContext);

  if (!context) {
    throw new Error(
      "useSuccessPopup must be used inside SuccessPopupProvider"
    );
  }

  return context;
}