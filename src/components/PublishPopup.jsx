
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import "./PublishPopup.css";

export default function PublishPopup() {
  const [visible, setVisible] = useState(false);
  const [closing, setClosing] = useState(false);
  const [animationKey, setAnimationKey] = useState(0);

  useEffect(() => {
    let closeTimer;
    let removeTimer;

    function showPopup() {
      clearTimeout(closeTimer);
      clearTimeout(removeTimer);

      setClosing(false);
      setAnimationKey((key) => key + 1);
      setVisible(true);

      closeTimer = setTimeout(() => {
        setClosing(true);
      }, 2600);

      removeTimer = setTimeout(() => {
        setVisible(false);
        setClosing(false);
      }, 3000);
    }

    window.addEventListener(
      "website-published",
      showPopup
    );

    return () => {
      clearTimeout(closeTimer);
      clearTimeout(removeTimer);

      window.removeEventListener(
        "website-published",
        showPopup
      );
    };
  }, []);

  if (!visible) return null;

  return createPortal(
    <div
      key={animationKey}
      className={`rd-publish-overlay ${
        closing ? "rd-publish-closing" : ""
      }`}
    >
      <div
        className="rd-publish-popup"
        role="status"
        aria-live="polite"
      >
        <div className="rd-publish-shine" />

        <div
          className="rd-publish-emblem"
          aria-hidden="true"
        >
          <div className="rd-publish-orbit" />
          <div className="rd-publish-orbit second" />

          <span className="rd-publish-spark s1">
            ✦
          </span>

          <span className="rd-publish-spark s2">
            ✧
          </span>

          <span className="rd-publish-spark s3">
            ✦
          </span>

          <span className="rd-publish-spark s4">
            ✧
          </span>

          <svg viewBox="0 0 112 112">
            <defs>
              <linearGradient
                id="rd-publish-gold"
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop
                  offset="0%"
                  stopColor="#fff2be"
                />

                <stop
                  offset="50%"
                  stopColor="#d8b36a"
                />

                <stop
                  offset="100%"
                  stopColor="#967039"
                />
              </linearGradient>
            </defs>

            <circle
              cx="56"
              cy="56"
              r="48"
              fill="#102a36"
              stroke="url(#rd-publish-gold)"
              strokeWidth="1.5"
            />

            <circle
              className="rd-publish-ring"
              cx="56"
              cy="56"
              r="40"
              fill="#163a33"
              stroke="#e5c781"
              strokeWidth="2"
            />

            <path
              className="rd-publish-tick"
              d="M35 54 L50 69 L77 42"
              fill="none"
              stroke="url(#rd-publish-gold)"
              strokeWidth="6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <div className="rd-publish-brand">
          <span />
          R DREAM
          <span />
        </div>

        <h2>Published Successfully</h2>

        <p>Your changes are now live.</p>
      </div>
    </div>,
    document.body
  );
}
