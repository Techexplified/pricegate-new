import { useState, useRef, useEffect } from "react";
import styles from "./CustomerTagDropdown.module.css";

const ChevronDownIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="6 9 12 15 18 9" />
  </svg>
);

export default function CustomerTagDropdown({ value, onChange }) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);
  const options = ["wholesale", "vip", "loyalty", "wholesale_partners", "beta_testers"];

  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleSelectOption = (option) => {
    onChange(option);
    setIsOpen(false);
  };

  return (
    <div className={styles.dropdownContainer} ref={containerRef}>
      <div
        className={`${styles.inputWrapper} ${isOpen ? styles.focused : ""}`}
        onClick={() => setIsOpen(!isOpen)}
      >
        <input
          type="text"
          className={styles.inputField}
          placeholder="Select or enter a tag..."
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onClick={(e) => e.stopPropagation()} // Let the user type freely without toggling isOpen on click
          onFocus={() => setIsOpen(true)}
        />
        <button type="button" className={styles.arrowButton}>
          <ChevronDownIcon />
        </button>
      </div>

      {isOpen && (
        <ul className={styles.optionsList}>
          {options.map((option) => (
            <li
              key={option}
              className={`${styles.optionItem} ${value === option ? styles.activeOption : ""}`}
              onClick={() => handleSelectOption(option)}
            >
              {option}
            </li>
          ))}
        </ul>
      )}
      <p className={styles.fieldHelpText}>Enter an existing customer tag (e.g. wholesale, vip).</p>
    </div>
  );
}
