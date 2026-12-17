// Doyen 3D kit: the frame every piece is drawn in, moving, still or as a
// picture (see motion.ts). MIT licence, part of Doyen.
import { Canvas } from '@react-three/fiber';
import { useMotion } from './motion';
export function Stage({ color = '#c8391a', picture, label, motion: forced, className, style, camera, children, }) {
    const allowed = useMotion();
    const motion = forced ?? allowed;
    const frame = { position: 'relative', width: '100%', height: 400, ...style };
    const name = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true };
    if (motion === 'picture') {
        const still = picture
            ? `center / cover no-repeat url("${picture.replace(/"/g, '%22')}")`
            : `radial-gradient(ellipse at 50% 45%, ${color} 0%, transparent 70%)`;
        return <div {...name} className={className} style={{ ...frame, background: still, opacity: picture ? 1 : 0.55 }} data-motion={motion}/>;
    }
    return (<div {...name} className={className} style={frame} data-motion={motion}>
      <Canvas frameloop={motion === 'moving' ? 'always' : 'demand'} dpr={[1, 2]} camera={camera ?? { position: [0, 0, 5], fov: 45 }} gl={{ antialias: true, alpha: true }}>
        {children}
      </Canvas>
    </div>);
}
