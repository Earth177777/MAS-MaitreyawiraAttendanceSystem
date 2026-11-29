package httpapi

// People's photos. An upload is read as a picture and written again as a plain JPEG, so
// only the picture is kept: details a camera adds, such as the place, are dropped.

import (
	"bytes"
	"errors"
	"image"
	"image/color"
	"image/draw"
	"image/jpeg"
	_ "image/png"
	"io"
	"net/http"

	"mas/server/internal/attendance"
)

const (
	maxPhoto     = 2 << 20
	maxPhotoSide = 1600 // the People page sends 600 at most
)

// cleanPhoto returns the picture as a new JPEG, or a message saying what is wrong.
func cleanPhoto(data []byte) ([]byte, string) {
	const unreadable = "Choose a JPEG or PNG picture."
	config, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || (format != "jpeg" && format != "png") {
		return nil, unreadable
	}
	// The size is checked before the pixels are read, so a small file cannot use much memory.
	if config.Width > maxPhotoSide || config.Height > maxPhotoSide {
		return nil, "The picture must be 1600 pixels or smaller on each side."
	}
	picture, _, err := image.Decode(bytes.NewReader(data))
	if err != nil {
		return nil, unreadable
	}
	// See-through parts become white.
	flat := image.NewRGBA(picture.Bounds())
	draw.Draw(flat, flat.Bounds(), image.NewUniform(color.White), image.Point{}, draw.Src)
	draw.Draw(flat, flat.Bounds(), picture, picture.Bounds().Min, draw.Over)
	var out bytes.Buffer
	if err := jpeg.Encode(&out, flat, &jpeg.Options{Quality: 85}); err != nil {
		return nil, unreadable
	}
	return out.Bytes(), ""
}

// photoPerson finds the person in the address, if the signed-in admin manages them.
func (s *server) photoPerson(w http.ResponseWriter, r *http.Request) (int64, bool) {
	person, err := s.store.StaffByID(r.Context(), pathID(r))
	if err != nil {
		failStore(w, err)
		return 0, false
	}
	return person.ID, s.allow(w, r, person.GroupID)
}

func (s *server) savePhoto(w http.ResponseWriter, r *http.Request) {
	id, ok := s.photoPerson(w, r)
	if !ok {
		return
	}
	data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxPhoto))
	var tooBig *http.MaxBytesError
	if errors.As(err, &tooBig) {
		fail(w, 413, "The picture must be 2 MB or smaller.")
		return
	}
	if err != nil {
		fail(w, 400, "The picture could not be read.")
		return
	}
	clean, problem := cleanPhoto(data)
	if problem != "" {
		fail(w, 400, problem)
		return
	}
	if err := s.store.SavePhoto(r.Context(), id, clean, s.opts.Now()); err != nil {
		failStore(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *server) deletePhoto(w http.ResponseWriter, r *http.Request) {
	id, ok := s.photoPerson(w, r)
	if !ok {
		return
	}
	if err := s.store.DeletePhoto(r.Context(), id); err != nil {
		failStore(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func writePhoto(w http.ResponseWriter, picture []byte, err error) {
	if err != nil {
		failStore(w, err)
		return
	}
	w.Header().Set("Content-Type", "image/jpeg")
	w.Write(picture)
}

func (s *server) adminPhoto(w http.ResponseWriter, r *http.Request) {
	id, ok := s.photoPerson(w, r)
	if !ok {
		return
	}
	picture, err := s.store.Photo(r.Context(), id)
	writePhoto(w, picture, err)
}

// kioskPhoto serves a check-in screen the photo of someone who checked in today.
func (s *server) kioskPhoto(w http.ResponseWriter, r *http.Request) {
	group := device(r).GroupID
	_, rules, ok := s.schedule(w, r, group)
	if !ok {
		return
	}
	picture, err := s.store.ScreenPhoto(r.Context(), group, pathID(r), attendance.WorkDate(s.opts.Now(), rules.Location))
	writePhoto(w, picture, err)
}
