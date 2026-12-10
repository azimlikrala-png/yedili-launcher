package live.yedilinw.mod;

import net.fabricmc.api.ClientModInitializer;
import net.fabricmc.fabric.api.client.screen.v1.ScreenEvents;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.GameMenuScreen;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gui.screen.TitleScreen;
import net.minecraft.client.render.RenderLayer;
import net.minecraft.text.Text;
import net.minecraft.util.Identifier;

/**
 * YediliNW tema: ana menude "Minecraft" yazisinin yerine logo, ESC (duraklatma) menusunde
 * mavi-beyaz arka plan ve logo. Sadece istemci tarafinda calisir.
 */
public class YediliClient implements ClientModInitializer {
    private static final Identifier LOGO = Identifier.of("yedilinw", "textures/gui/logo.png");
    private static final int LOGO_W = 700;
    private static final int LOGO_H = 602;

    // Renkler (ARGB)
    private static final int BLUE_TOP = 0xCC0A2A8A;
    private static final int BLUE_BOTTOM = 0xCC2A7BFF;

    @Override
    public void onInitializeClient() {
        ScreenEvents.AFTER_INIT.register((client, screen, scaledWidth, scaledHeight) -> {
            if (screen instanceof TitleScreen) {
                // Buton ve arka plan cizildikten SONRA, vanilya basligin ustunu kapatip logoyu ciz.
                ScreenEvents.afterRender(screen).register((s, ctx, mouseX, mouseY, delta) -> drawTitleLogo(s, ctx));
            } else if (screen instanceof GameMenuScreen) {
                // Butonlarin ARKASINA mavi tema: beforeRender.
                ScreenEvents.beforeRender(screen).register((s, ctx, mouseX, mouseY, delta) -> drawPauseTheme(s, ctx));
                // Logo ve sunucu adi butonlarin ustune, kenarda oldugu icin cakismaz.
                ScreenEvents.afterRender(screen).register((s, ctx, mouseX, mouseY, delta) -> drawPauseLogo(s, ctx));
            }
        });
    }

    private static void drawTitleLogo(Screen s, DrawContext ctx) {
        int w = s.width;
        // Vanilya "MINECRAFT" basligi yaklasik y=30..~75 araliginda, ortada.
        int coverW = 300;
        int coverH = 72;
        int cx = w / 2;
        ctx.fillGradient(cx - coverW / 2, 14, cx + coverW / 2, 14 + coverH, 0xFF0A2A8A, 0xFF1347D6);

        int h = 64;
        int lw = Math.round(h * (LOGO_W / (float) LOGO_H));
        ctx.drawTexture(RenderLayer::getGuiTextured, LOGO, cx - lw / 2, 18, 0f, 0f, lw, h, lw, h);
    }

    private static void drawPauseTheme(Screen s, DrawContext ctx) {
        ctx.fillGradient(0, 0, s.width, s.height, BLUE_TOP, BLUE_BOTTOM);
    }

    private static void drawPauseLogo(Screen s, DrawContext ctx) {
        int h = Math.min(90, Math.max(48, s.height / 5));
        int lw = Math.round(h * (LOGO_W / (float) LOGO_H));
        ctx.drawTexture(RenderLayer::getGuiTextured, LOGO, 10, 10, 0f, 0f, lw, h, lw, h);

        Text ip = Text.literal("yedilinw.mangoohost.live");
        var tr = net.minecraft.client.MinecraftClient.getInstance().textRenderer;
        ctx.drawCenteredTextWithShadow(tr, ip, s.width / 2, s.height - 16, 0xFFFFFFFF);
    }
}
