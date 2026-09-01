import styles from "./GettingStartedCard.module.css";

// SVG checkmark for completed steps
const CheckIcon = () => (
  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

export default function GettingStartedCard({ steps = [] }) {
  return (
    <div className={styles.card}>
      <h2 className={styles.title}>Getting started</h2>
      <div className={styles.stepsList}>
        {steps.map((step, index) => {
          const isCompleted = step.status === "completed";
          const isLast = index === steps.length - 1;

          return (
            <div key={index} className={styles.stepItem}>
              {/* Step indicator column */}
              <div className={styles.indicatorCol}>
                <div
                  className={`${styles.circle} ${
                    isCompleted ? styles.completed : styles.pending
                  }`}
                >
                  {isCompleted && <CheckIcon />}
                </div>
                {!isLast && <div className={styles.connectorLine}></div>}
              </div>

              {/* Step content column */}
              <div className={styles.contentCol}>
                <h3 className={`${styles.stepTitle} ${isCompleted ? styles.titleCompleted : ""}`}>
                  {step.title}
                </h3>
                <p className={styles.stepDescription}>{step.description}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
