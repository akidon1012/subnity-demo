import logoMark from "../assets/brand/logo-mark.svg";
import styles from "./BrandLogo.module.scss";

export default function BrandLogo() {
  return (
    <div className={styles.lockup}>
      <img src={logoMark} alt="" />
      <span>subnity</span>
    </div>
  );
}
