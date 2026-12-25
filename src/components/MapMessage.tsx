import styles from './MapMessage.module.css';

/** Until there is something on the map: pins and their names would lie under it. */
export const MapLoading = () => <p className={styles.loading}>지도를 불러오는 중이에요.</p>;

/** Stays, so it is a strip above the map and not on it. */
export const MapBare = () => (
  <p className={styles.bare}>지도 배경을 불러오지 못했어요. 장소 위치만 보여 드려요.</p>
);
