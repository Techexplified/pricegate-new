import FormSection from "../FormSection/FormSection";
import styles from "./UnauthorizedExperienceSection.module.css";

const ChevronDownIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="6 9 12 15 18 9" />
  </svg>
);

export default function UnauthorizedExperienceSection({
  experienceValue,
  onChangeExperience,
  messageValue,
  onChangeMessage,
}) {
  const experiences = ["Replace price with text", "Hide price"];
  const maxMessageLength = 60;

  const handleMessageChange = (e) => {
    const val = e.target.value;
    if (val.length <= maxMessageLength) {
      onChangeMessage(val);
    }
  };

  return (
    <>
      <FormSection
        label="Unauthorized experience"
        helperText="Choose what unauthorized visitors see."
        showDivider={true}
      >
        <div className={styles.selectWrapper}>
          <select
            className={styles.selectField}
            value={experienceValue}
            onChange={(e) => onChangeExperience(e.target.value)}
          >
            {experiences.map((exp) => (
              <option key={exp} value={exp}>
                {exp}
              </option>
            ))}
          </select>
          <span className={styles.selectArrow}>
            <ChevronDownIcon />
          </span>
        </div>
      </FormSection>

      <FormSection
        label="Message"
        helperText="This message will be shown instead of the price."
        showDivider={false} // Will be followed by the InfoBanner, no divider line needed before InfoBanner
      >
        <div className={styles.inputContainer}>
          <input
            type="text"
            className={styles.textInput}
            value={messageValue}
            onChange={handleMessageChange}
            placeholder="Login to view price"
            maxLength={maxMessageLength}
          />
          <span className={styles.counter}>
            {messageValue.length}/{maxMessageLength}
          </span>
        </div>
      </FormSection>
    </>
  );
}
