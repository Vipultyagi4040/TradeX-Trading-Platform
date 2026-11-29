import '../../components/royal/royalViolet.css';
import {
  SpaceBackground,
  STAGE_FULL_HEIGHT,
  useRoyalStageLayout,
} from '../../components/royal/SpaceBackground.jsx';
import { RoyalNavbar } from '../../components/royal/RoyalNavbar.jsx';
import { RoyalHero } from '../../components/royal/RoyalHero.jsx';
import { RoyalDashboard } from '../../components/royal/RoyalDashboard.jsx';
import { RoyalFeatureSections } from '../../components/royal/RoyalFeatureSections.jsx';

export default function RoyalLandingPage() {
  const { vw, vh, isMobile, scale, reducedMotion, go } = useRoyalStageLayout();

  const rootClasses = ['rv-root'];
  if (isMobile) rootClasses.push('rv-m');
  if (reducedMotion) rootClasses.push('rv-rm');
  if (go) rootClasses.push('rv-go');

  const viewportStyle = isMobile
    ? undefined
    : { height: `${Math.max(vh, Math.round(STAGE_FULL_HEIGHT * scale))}px` };

  const stageStyle = isMobile
    ? undefined
    : {
        transform: `translateX(-50%) scale(${scale})`,
        left: '50%',
      };

  return (
    <div className={rootClasses.join(' ')} data-testid="royal-violet-root">
      <SpaceBackground
        vw={vw}
        vh={vh}
        isMobile={isMobile}
        scale={scale}
        reducedMotion={reducedMotion}
      />

      <main id="top">
        <div className="rv-stage-viewport" style={viewportStyle}>
          <div className="rv-stage" style={stageStyle}>
            <RoyalNavbar ctaTo="/register" />
            <RoyalHero getStartedTo="/register" />
            <RoyalDashboard reducedMotion={reducedMotion} />
          </div>
        </div>

        <RoyalFeatureSections />
      </main>
    </div>
  );
}
