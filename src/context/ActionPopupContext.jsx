import {
  createContext,
  useContext,
  useState,
  useCallback,
} from "react";

import ActionPopup from "../components/ActionPopup";

const ActionPopupContext = createContext(null);

export function ActionPopupProvider({ children }) {
  const [popup, setPopup] = useState(null);

  const showPopup = useCallback(
    (type = "save", options = {}) => {
      const details =
        typeof options === "string"
          ? { message: options }
          : options;

      setPopup({
        ...details,
        type,
      });
    },
    []
  );

  const closePopup = useCallback(() => {
    setPopup(null);
  }, []);

  return (
    <ActionPopupContext.Provider value={showPopup}>
      {children}

      {popup && (
        <ActionPopup
          isOpen={true}
          type={popup.type}
          title={popup.title}
          message={popup.message}
          onReceipt={popup.onReceipt}
          onRetry={popup.onRetry}
          onClose={closePopup}
        />
      )}
    </ActionPopupContext.Provider>
  );
}

export function useActionPopup() {
  const context = useContext(ActionPopupContext);

  if (!context) {
    throw new Error(
      "useActionPopup must be used inside ActionPopupProvider"
    );
  }

  return context;
}