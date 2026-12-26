package com.unistay.desk

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.viewmodel.compose.viewModel
import com.unistay.desk.ui.components.LoadingStateView
import com.unistay.desk.ui.screens.MfaChallengeScreen
import com.unistay.desk.ui.screens.SetupSignInScreen
import com.unistay.desk.ui.screens.WorkspaceShell
import com.unistay.desk.ui.state.AppStage
import com.unistay.desk.ui.state.AppViewModel
import com.unistay.desk.ui.theme.UniStayTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val app = application as UniStayApp
        setContent {
            UniStayTheme {
                val vm: AppViewModel = viewModel(
                    factory = AppViewModel.Factory(app),
                )
                LaunchedEffect(Unit) {
                    app.onSessionExpired = { vm.handleForcedSignOut("Session expired. Sign in again.") }
                }
                val state by vm.uiState.collectAsState()
                Surface(modifier = Modifier.fillMaxSize()) {
                    when (state.stage) {
                        AppStage.BOOTING -> Box(Modifier.fillMaxSize()) {
                            LoadingStateView("Restoring secure session…")
                        }
                        AppStage.SIGN_IN -> SetupSignInScreen(state = state, vm = vm)
                        AppStage.MFA_CHALLENGE -> MfaChallengeScreen(state = state, vm = vm)
                        AppStage.WORKSPACE -> WorkspaceShell(state = state, vm = vm)
                    }
                }
            }
        }
    }
}
