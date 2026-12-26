package com.unistay.desk.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

object UniStayColors {
    val Emerald = Color(0xFF1D6857)
    val EmeraldDark = Color(0xFF144D40)
    val EmeraldLight = Color(0xFF56B098)
    val SoftMint = Color(0xFFEDF5F1)
    val SoftMintDark = Color(0xFF18312B)

    val WarmBg = Color(0xFFF6F7F8)
    val WarmSurface = Color(0xFFFFFFFF)
    val Ink = Color(0xFF182B2B)
    val Muted = Color(0xFF697676)
    val Line = Color(0xFFE4E9E7)

    val DarkBg = Color(0xFF0E1514)
    val DarkSurface = Color(0xFF15201E)
    val DarkSurfaceVariant = Color(0xFF1E2D2A)
    val DarkInk = Color(0xFFE8EFEA)
    val DarkMuted = Color(0xFF9EB0AA)
    val DarkLine = Color(0xFF283A36)

    val Amber = Color(0xFFA55D24)
    val AmberBg = Color(0xFFFFF5EB)
    val AmberBgDark = Color(0xFF332315)

    val Danger = Color(0xFF9E3426)
    val DangerBg = Color(0xFFFFF3F1)
    val DangerBgDark = Color(0xFF381C18)
    val DangerBorder = Color(0xFFF1D8D3)
}

private val LightColorScheme = lightColorScheme(
    primary = UniStayColors.Emerald,
    onPrimary = Color.White,
    primaryContainer = UniStayColors.SoftMint,
    onPrimaryContainer = UniStayColors.EmeraldDark,
    secondary = UniStayColors.EmeraldDark,
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFE3EEEA),
    onSecondaryContainer = UniStayColors.Ink,
    tertiary = UniStayColors.Amber,
    onTertiary = Color.White,
    tertiaryContainer = UniStayColors.AmberBg,
    onTertiaryContainer = UniStayColors.Amber,
    background = UniStayColors.WarmBg,
    onBackground = UniStayColors.Ink,
    surface = UniStayColors.WarmSurface,
    onSurface = UniStayColors.Ink,
    surfaceVariant = Color(0xFFEEF2F0),
    onSurfaceVariant = UniStayColors.Muted,
    outline = UniStayColors.Line,
    outlineVariant = Color(0xFFE9EEEC),
    error = UniStayColors.Danger,
    onError = Color.White,
    errorContainer = UniStayColors.DangerBg,
    onErrorContainer = UniStayColors.Danger,
)

private val DarkColorScheme = darkColorScheme(
    primary = UniStayColors.EmeraldLight,
    onPrimary = Color(0xFF0A241E),
    primaryContainer = UniStayColors.SoftMintDark,
    onPrimaryContainer = Color(0xFFBDE7D8),
    secondary = Color(0xFF7BC7B0),
    onSecondary = Color(0xFF0D2822),
    secondaryContainer = Color(0xFF1D352F),
    onSecondaryContainer = UniStayColors.DarkInk,
    tertiary = Color(0xFFE0A46C),
    onTertiary = Color(0xFF2D1906),
    tertiaryContainer = UniStayColors.AmberBgDark,
    onTertiaryContainer = Color(0xFFF5C99E),
    background = UniStayColors.DarkBg,
    onBackground = UniStayColors.DarkInk,
    surface = UniStayColors.DarkSurface,
    onSurface = UniStayColors.DarkInk,
    surfaceVariant = UniStayColors.DarkSurfaceVariant,
    onSurfaceVariant = UniStayColors.DarkMuted,
    outline = UniStayColors.DarkLine,
    outlineVariant = Color(0xFF21312D),
    error = Color(0xFFF29B8E),
    onError = Color(0xFF3E100A),
    errorContainer = UniStayColors.DangerBgDark,
    onErrorContainer = Color(0xFFFFCFC8),
)

private val UniStayTypography = Typography(
    headlineLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 28.sp,
        lineHeight = 34.sp,
        letterSpacing = (-0.6).sp,
    ),
    headlineMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 22.sp,
        lineHeight = 28.sp,
        letterSpacing = (-0.4).sp,
    ),
    titleLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 18.sp,
        lineHeight = 24.sp,
        letterSpacing = (-0.2).sp,
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 15.sp,
        lineHeight = 20.sp,
    ),
    bodyLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 15.sp,
        lineHeight = 22.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 13.sp,
        lineHeight = 19.sp,
    ),
    labelLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 13.sp,
        lineHeight = 18.sp,
    ),
    labelSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 11.sp,
        lineHeight = 14.sp,
        letterSpacing = 0.5.sp,
    ),
)

fun TextStyle.tabular(): TextStyle = copy(fontFeatureSettings = "tnum")

@Composable
fun UniStayTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme,
        typography = UniStayTypography,
        content = content,
    )
}
