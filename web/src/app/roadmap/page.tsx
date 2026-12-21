import RoadmapMap from './RoadmapMap';
import styles from './Roadmap.module.css';

export const metadata = {
  title: 'Project map — Patternflow',
  description:
    'Where Patternflow has been and where it is going: from a web-art experiment to an instrument people build at home, and the plans after that, across PCB, enclosure, firmware, pattern tools, guides and community.',
};

export default function RoadmapPage() {
  return (
    <main className={styles.fullShell}>
      <RoadmapMap />
    </main>
  );
}
