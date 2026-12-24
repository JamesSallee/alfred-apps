package study.alfred.watch

import androidx.wear.protolayout.ActionBuilders
import androidx.wear.protolayout.ColorBuilders.argb
import androidx.wear.protolayout.DimensionBuilders.dp
import androidx.wear.protolayout.DimensionBuilders.expand
import androidx.wear.protolayout.LayoutElementBuilders
import androidx.wear.protolayout.ModifiersBuilders
import androidx.wear.protolayout.ResourceBuilders
import androidx.wear.protolayout.TimelineBuilders
import androidx.wear.tiles.RequestBuilders
import androidx.wear.tiles.TileBuilders
import androidx.wear.tiles.TileService
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture

/** A swipe from the watch face: the Study's bell. One tap and Alfred is listening. */
class AlfredTile : TileService() {
    override fun onTileRequest(request: RequestBuilders.TileRequest): ListenableFuture<TileBuilders.Tile> {
        val open = ActionBuilders.LaunchAction.Builder().setAndroidActivity(
            ActionBuilders.AndroidActivity.Builder().setPackageName(packageName).setClassName(MainActivity::class.java.name).build()
        ).build()
        val bell = LayoutElementBuilders.Box.Builder()
            .setWidth(dp(104f)).setHeight(dp(104f))
            .setModifiers(
                ModifiersBuilders.Modifiers.Builder()
                    .setClickable(ModifiersBuilders.Clickable.Builder().setId("speak").setOnClick(open).build())
                    .setSemantics(ModifiersBuilders.Semantics.Builder().setContentDescription("Speak to Alfred").build())
                    .setBackground(
                        ModifiersBuilders.Background.Builder().setColor(argb(getColor(R.color.green)))
                            .setCorner(ModifiersBuilders.Corner.Builder().setRadius(dp(52f)).build()).build()
                    ).build()
            )
            .addContent(LayoutElementBuilders.Image.Builder().setResourceId("bell").setWidth(dp(72f)).setHeight(dp(72f)).build())
            .build()
        val root = LayoutElementBuilders.Box.Builder().setWidth(expand()).setHeight(expand()).addContent(bell).build()
        return Futures.immediateFuture(
            TileBuilders.Tile.Builder().setResourcesVersion("1")
                .setTileTimeline(TimelineBuilders.Timeline.fromLayoutElement(root)).build()
        )
    }

    override fun onTileResourcesRequest(request: RequestBuilders.ResourcesRequest): ListenableFuture<ResourceBuilders.Resources> =
        Futures.immediateFuture(
            ResourceBuilders.Resources.Builder().setVersion("1").addIdToImageMapping(
                "bell",
                ResourceBuilders.ImageResource.Builder().setAndroidResourceByResId(
                    ResourceBuilders.AndroidImageResourceByResId.Builder().setResourceId(R.drawable.ic_bell).build()
                ).build()
            ).build()
        )
}
