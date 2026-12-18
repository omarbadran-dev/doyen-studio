// Command doyen-studio is the desktop app of Doyen Studio: chats and terminals
// with the AI tools, a client project with the ten stages of its journey, the
// project's files and its Git history.
//
// "doyen-studio <folder>" opens that project straight away, and
// "doyen-studio doyen://join#…" opens the join screen with that team invite.
package main

import (
	"context"
	"embed"
	"io"
	"log"
	"os"
	"path/filepath"
	"time"

	"github.com/omarbadran-dev/Doyen/studio/app/internal/plan"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/project"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/settings"
	"github.com/omarbadran-dev/Doyen/studio/app/internal/stats"
	"github.com/wailsapp/wails/v3/pkg/application"
	"github.com/wailsapp/wails/v3/pkg/events"
)

// The built frontend is compiled into the binary.
//
//go:embed all:frontend/dist
var assets embed.FS

func main() {
	// Claude Code runs Studio as its status line; see internal/plan.
	if len(os.Args) == 3 && os.Args[1] == plan.StatusLineFlag {
		input, _ := io.ReadAll(io.LimitReader(os.Stdin, 1<<20))
		if err := plan.StatusLine(os.Args[2], plan.ClaudeHome(), input, os.Stdout, time.Now()); err != nil {
			os.Exit(1)
		}
		return
	}
	if err := checkServerHost(); err != nil {
		log.Fatal(err)
	}
	home, err := settings.Home()
	if err != nil {
		log.Fatal(err)
	}
	preferences := newSettingsService(home)
	work := stats.Open(home)

	projects := &ProjectService{home: home, stats: work}
	voice := newVoiceService(home)
	invites := &InviteService{pending: inviteLink(os.Args[1:])}
	if len(os.Args) > 1 && invites.pending == "" {
		dir, err := filepath.Abs(os.Args[1])
		if err == nil {
			_, err = projects.keep(project.Open(dir))
		}
		if err != nil {
			log.Fatal(err)
		}
	}
	terminals := &TerminalService{projects: projects, claudeArgs: func() []string { return claudeArgs(home) }}
	ais := newAIService(home)
	ais.ponytail = func() bool { return preferences.Get().Ponytail }
	chats := newChatService(projects, ais, terminals)
	chats.home = home
	directions := newDirectionService(projects)
	teams := newTeamService(projects, home)
	projects.assign = teams.assign

	app := application.New(application.Options{
		Name:        "Doyen Studio",
		Description: "From the first client meeting to a launched website",
		Services: []application.Service{
			application.NewService(&AppService{}),
			application.NewService(newUpdateService()),
			application.NewService(newZernioService()),
			application.NewService(newLogService()),
			application.NewService(preferences),
			application.NewService(projects),
			application.NewService(terminals),
			application.NewService(ais),
			application.NewService(chats),
			application.NewService(newSkillsService()),
			application.NewService(voice),
			application.NewService(&FileService{projects: projects}),
			application.NewService(&ComponentService{projects: projects}),
			application.NewService(newDocumentService(projects)),
			application.NewService(newMeetingService(projects, voice)),
			application.NewService(newReferenceService(projects)),
			application.NewService(directions),
			application.NewService(newDesignService(projects)),
			application.NewService(newPreviewService(projects)),
			application.NewService(newLaunchService(projects, terminals)),
			application.NewService(newImageService(home, projects)),
			application.NewService(newBannerService(projects)),
			application.NewService(newLogoService(projects)),
			application.NewServiceWithOptions(newVideoService(projects, directions), application.ServiceOptions{Route: videoRoute}),
			application.NewService(teams),
			application.NewService(invites),
			application.NewService(&GitService{projects: projects}),
			application.NewService(&BranchService{projects: projects, chats: chats}),
			application.NewService(&StatsService{log: work}),
		},
		Assets: application.AssetOptions{
			Handler:    application.AssetFileServerFS(assets),
			Middleware: guardRuntime,
		},
		SingleInstance: oneWindow(invites),
		Mac: application.MacOptions{
			ApplicationShouldTerminateAfterLastWindowClosed: true,
		},
	})
	emit := func(event string, data any) { app.Event.Emit(event, data) }
	terminals.emit, chats.emit, teams.emit, invites.emit = emit, emit, emit, emit
	// macOS hands a clicked doyen:// link to the app as an event, not an argument.
	app.Event.OnApplicationEvent(events.Common.ApplicationLaunchedWithUrl, func(event *application.ApplicationEvent) {
		invites.deliver(event.Context().URL())
	})
	go teams.autoSync(context.Background())

	app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:            "Doyen Studio",
		Width:            1360,
		Height:           860,
		MinWidth:         760, // room for the sidebar beside the work; narrower squeezed both (#260)
		MinHeight:        520,
		BackgroundColour: application.NewRGB(251, 246, 238),
		URL:              "/",
	})

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}

// oneWindow makes a second launch, such as a click on an invite link while
// Studio is open, hand its invite to the open window instead of opening another.
func oneWindow(invites *InviteService) *application.SingleInstanceOptions {
	if !canKeepOneWindow() {
		return nil
	}
	return &application.SingleInstanceOptions{
		UniqueID: "dev.doyen.studio",
		OnSecondInstanceLaunch: func(data application.SecondInstanceData) {
			invites.deliver(inviteLink(data.Args))
			if window := application.Get().Window.Current(); window != nil {
				window.Restore()
				window.Focus()
			}
		},
	}
}

// claudeArgs make Studio the status line of the Claude Code it opens, so it
// hears how much of the Claude plan is used. Without them Claude Code still
// opens, without the limits.
func claudeArgs(home string) []string {
	self, err := os.Executable()
	if err == nil {
		self, err = filepath.EvalSymlinks(self)
	}
	if err != nil {
		return nil
	}
	args, err := plan.ClaudeSettings(home, self)
	if err != nil {
		log.Printf("plan: %v", err)
	}
	return args
}
