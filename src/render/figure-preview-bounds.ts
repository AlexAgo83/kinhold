import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";

export type PreviewBounds = { min: Vector3; max: Vector3 };

export function measurePreviewFigure(
	root: TransformNode,
	full: boolean,
	inspectSoles = false,
) {
	const soles = [Infinity, Infinity] as [number, number];
	const min = new Vector3(Infinity, Infinity, Infinity);
	const max = new Vector3(-Infinity, -Infinity, -Infinity);
	const local = new Vector3();
	const world = new Vector3();
	root.computeWorldMatrix(true);
	for (const mesh of root.getChildMeshes()) {
		if (!mesh.isEnabled() || !mesh.isVisible || !mesh.getTotalVertices())
			continue;
		if (
			!full &&
			!/^(?:skin(?:$|-(?:boots|trousers))|garment-(?:boots|trousers))/.test(
				mesh.name,
			)
		)
			continue;
		const feet =
			inspectSoles &&
			/^(?:garment|skin)-boots(?:_primitive\d+)?$/.test(mesh.name);
		const matrix = mesh.computeWorldMatrix(true);
		const positions = mesh.getPositionData(true, true);
		if (!positions) continue;
		for (let i = 0; i < positions.length; i += 3) {
			local.set(
				positions[i] ?? 0,
				positions[i + 1] ?? 0,
				positions[i + 2] ?? 0,
			);
			Vector3.TransformCoordinatesToRef(local, matrix, world);
			min.minimizeInPlace(world);
			max.maximizeInPlace(world);
			if (feet) {
				const side = world.x < 0 ? 0 : 1;
				soles[side] = Math.min(soles[side], world.y);
			}
		}
	}
	return { min, max, soles };
}

function corners({ min, max }: PreviewBounds) {
	return [min.x, max.x].flatMap((x) =>
		[min.y, max.y].flatMap((y) =>
			[min.z, max.z].map((z) => new Vector3(x, y, z)),
		),
	);
}

export function fitPreviewBody(
	camera: ArcRotateCamera,
	bounds: PreviewBounds,
	aspect: number,
) {
	camera.target.copyFrom(Vector3.Center(bounds.min, bounds.max));
	const view = camera.getViewMatrix(true);
	const halfVertical = Math.tan(camera.fov / 2) * 0.82;
	const halfHorizontal = halfVertical * aspect;
	const extraDistance = Math.max(
		...corners(bounds).map((corner) => {
			const { x, y, z } = Vector3.TransformCoordinates(corner, view);
			return (
				z + Math.max(Math.abs(x) / halfHorizontal, Math.abs(y) / halfVertical)
			);
		}),
	);
	camera.radius += extraDistance;
}

export function projectPreviewBounds(
	camera: ArcRotateCamera,
	bounds: PreviewBounds,
) {
	const transform = camera.getTransformationMatrix();
	const projected = corners(bounds).map((corner) =>
		Vector3.TransformCoordinates(corner, transform),
	);
	return {
		x: Math.max(...projected.map(({ x }) => Math.abs(x))),
		y: Math.max(...projected.map(({ y }) => Math.abs(y))),
	};
}
