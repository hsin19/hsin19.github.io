import worldCloudsImg from "../assets/world-clouds.webp";
import worldSkyMaskImg from "../assets/world-sky-mask.webp";

/**
 * The clouds over the continent. They are not in world-ground.webp, which has plain sky there. The mask lets them pass
 * behind the spire and sink below the horizon. Both pictures cover rows 260 to 1010 of the ground's 2160.
 */
export default function WorldClouds() {
    const mask = `url(${worldSkyMaskImg}) 0 0 / 100% 100% no-repeat`;
    return (
        <div
            className="absolute top-[12.0370%] left-0 h-[34.7222%] w-full overflow-hidden"
            style={{ mask, WebkitMask: mask }}
        >
            {/* Three, because one is a little narrower than the ground. They overlap by a pixel each. */}
            <div className="cloud-drift absolute inset-y-0 left-0 w-[267.1875%] [--copies:3] [--round:320s]">
                <img src={worldCloudsImg} alt="" className="h-full w-[calc((100%+2px)/3)]" />
                <img src={worldCloudsImg} alt="" className="h-full w-[calc((100%+2px)/3)]" />
                <img src={worldCloudsImg} alt="" className="h-full w-[calc((100%+2px)/3)]" />
            </div>
        </div>
    );
}
